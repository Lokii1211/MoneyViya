export function cleanPhone(phone) {
  const digits = String(phone ?? '').replace(/\D/g, '')
  return /^(?:91)?\d{10}$/.test(digits) ? digits.slice(-10) : ''
}

export function sessionHeaders() {
  return { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (localStorage.getItem('mv_token') || '') }
}

export function validAmount(value) {
  return /^\d{1,10}(\.\d{1,2})?$/.test(String(value)) && Number(value) > 0
}

// Indian ledger dates are independent of the device and server time zones.
const IST = 330 * 60000
export function ledgerDate(date) {
  // Postgres stores transaction.created_at as a UTC timestamp without a zone.
  const utc = typeof date === 'string' && /^\d{4}-\d\d-\d\d[T ]\d\d:\d\d:\d\d(?:\.\d+)?$/.test(date) ? date + 'Z' : date
  return new Date(new Date(utc).getTime() + IST).toISOString().slice(0, 10)
}

export function monthWindow(now) {
  const date = new Date(new Date(now).getTime() + IST)
  return [0, 1].map(i => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + i, 1) - IST).toISOString())
}

export function totals(rows, now = new Date()) {
  const today = ledgerDate(now)
  let income = 0, expense = 0, spent = 0
  for (const t of rows) {
    if (!t.created_at || !Number.isFinite(Date.parse(t.created_at))) continue
    const date = ledgerDate(t.created_at)
    if (!date.startsWith(today.slice(0,7)) || !validAmount(t.amount)) continue
    const paise = Math.round(Number(t.amount) * 100)
    if (t.type === 'income') income += paise
    if (t.type === 'expense') {
      expense += paise
      if (date === today) spent += paise
    }
  }
  return { income: income / 100, expense: expense / 100, todaySpent: spent / 100, net: (income - expense) / 100 }
}

export function ledgerCSV(rows) {
  const quote = v => {
    let text = String(v ?? '').replace(/[\r\n\t]/g, ' ')
    if (/^\s*[=+@-]/.test(text)) text = "'" + text
    return '"' + text.replaceAll('"', '""') + '"'
  }
  return ['Date (IST),Type,Amount (INR),Category,Note', ...rows.map(t =>
    [ledgerDate(t.created_at), t.type, t.amount, t.category, t.description].map(quote).join(',')
  )].join('\r\n')
}

export function ledgerMonth(offset, now = new Date()) {
  const [y, m] = ledgerDate(now).split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + offset, 1, 12))
}

export function ledgerLabel(timestamp) {
  return new Date(ledgerDate(timestamp) + 'T12:00:00Z').toLocaleDateString('en-IN',
    { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })
}

export function lastWeek(rows, now = new Date()) {
  const days = Array.from({length:7}, (_, i) => ({
    date: ledgerDate(new Date(now.getTime() - (6-i)*86400000)), paise: 0,
  }))
  const byDate = new Map(days.map(d => [d.date,d]))
  for (const row of rows) {
    if (row.type !== 'expense' || !validAmount(row.amount) || !Number.isFinite(Date.parse(row.created_at))) continue
    const day = byDate.get(ledgerDate(row.created_at))
    if (day) day.paise += Math.round(Number(row.amount)*100)
  }
  return {
    days, active: days.filter(d=>d.paise>0).length,
    spent: days.reduce((n,d)=>n+d.paise,0)/100,
  }
}

export function checkinWeek(week, confirmed) {
  const dates = new Set(confirmed)
  const days = week.days.map(d => ({
    ...d, status: d.paise > 0 ? 'logged' : dates.has(d.date) ? 'no spend' : 'open',
  }))
  const completed = days.filter(d => d.status !== 'open').length
  return { days, completed, today: days[6].status }
}
