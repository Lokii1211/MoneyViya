import { ledgerDate, monthWindow, validAmount } from './account'

export function monthBounds(now) {
  const [start, end] = monthWindow(now)
  const [from] = monthWindow(new Date(Date.parse(start) - 1))
  const today = ledgerDate(now)
  const days = (Date.parse(end) - Date.parse(start)) / 86400000
  const previousDays = (Date.parse(start) - Date.parse(from)) / 86400000
  const elapsed = Number(today.slice(-2))
  return { from, start, end, today, days, elapsed, paired: Math.min(elapsed, previousDays) }
}

export function monthReview(rows, now) {
  const bounds = monthBounds(now)
  const { today, from, paired, days, elapsed } = bounds
  const previous = ledgerDate(from).slice(0, 7)
  const current = today.slice(0, 7)
  const categories = new Map()
  const dates = new Set()
  let income = 0, spent = 0, compared = 0, prior = 0
  for (const row of rows) {
    if (!validAmount(row.amount) || !row.created_at || !Number.isFinite(Date.parse(row.created_at))) continue
    const day = ledgerDate(row.created_at)
    const month = day.slice(0, 7)
    if (day > today || (month !== current && month !== previous)) continue
    const paise = Math.round(Number(row.amount) * 100)
    if (row.type === 'income' && month === current) income += paise
    if (row.type !== 'expense') continue
    const name = String(row.category || 'Other').trim() || 'Other'
    const group = categories.get(name) || { name, amount:0, prior:0, compared:0, dates:new Set() }
    const comparable = Number(day.slice(-2)) <= paired
    if (month === current) {
      dates.add(day)
      group.dates.add(day)
      spent += paise
      group.amount += paise
      if (comparable) { compared += paise; group.compared += paise }
    } else if (comparable) {
      prior += paise
      group.prior += paise
    }
    if (group.prior || group.amount) categories.set(name, group)
  }
  const forecast = (amount, count) => count < 3 || elapsed === days ? null : Math.round(amount * days / elapsed) / 100
  return {
    ...bounds, previous, current, income:income/100, spent:spent/100, net:(income-spent)/100,
    pairedSpend:compared/100, prior:prior/100, change:prior ? (compared-prior)/100 : null,
    projected:forecast(spent, dates.size), tracked:dates.size,
    categories: Array.from(categories.values(), g => ({
      name:g.name, amount:g.amount/100, prior:g.prior/100, compared:g.compared/100,
      projected:forecast(g.amount, g.dates.size), share:spent ? g.amount/spent : 0
    })).sort((a,b) => b.amount - a.amount || b.prior - a.prior)
  }
}

export async function loadMonths(api, phone, now, includeBills) {
  const { from, end, today } = monthBounds(now)
  const [rows, bills] = await Promise.all([
    api.transactionRange(phone, from, end),
    includeBills ? api.billLedger(phone) : []
  ])
  const due = bills.filter(b => b.status !== 'paid' && validAmount(b.amount) &&
    b.due_date >= today && b.due_date < ledgerDate(end))
  return { ...monthReview(rows, now), due,
    dueTotal:due.reduce((sum,b) => sum + Math.round(Number(b.amount)*100), 0)/100 }
}
