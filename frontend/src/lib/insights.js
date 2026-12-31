import { ledgerDate, validAmount, lastWeek } from './account'

export function reviewWeeks(rows, now = new Date()) {
  const current = lastWeek(rows, now)
  const prior = lastWeek(rows, new Date(now.getTime()-7*86400000))
  const matches = new Map()
  const byCategory = new Map()
  for (const row of rows) {
    if (row.type !== 'expense' || !validAmount(row.amount) || !Number.isFinite(Date.parse(row.created_at))) continue
    const date = ledgerDate(row.created_at)
    if (date < prior.days[0].date || date > current.days[6].date) continue
    const category = String(row.category || '').trim().replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u, '').trim().toLowerCase() || 'other'
    const paise = Math.round(Number(row.amount)*100)
    if (!byCategory.has(category)) byCategory.set(category,{category,latest:0,previous:0})
    const windowKey = date>=current.days[0].date ? 'latest' : 'previous'
    byCategory.get(category)[windowKey]+=paise
    const key = category + ':' + paise
    if (!matches.has(key)) matches.set(key,{category,paise,dates:new Set()})
    matches.get(key).dates.add(date)
  }
  const repeats = [...matches.values()].filter(m=>m.dates.size>=3)
    .map(m=>({category:m.category,amount:m.paise/100,days:m.dates.size}))
    .sort((a,b)=>b.days-a.days || b.amount-a.amount)
  const sum = week => week.days.reduce((total,d)=>total+d.paise,0)
  const changes = [...byCategory.values()].map(({category,latest,previous})=>({
    category, latest:latest/100, previous:previous/100, change:(latest-previous)/100,
  })).sort((a,b)=>Math.abs(b.change)-Math.abs(a.change) || b.latest-a.latest)
  return {current, prior, changes, difference:current.active && prior.active ? (sum(current)-sum(prior))/100 : null, repeats}
}
