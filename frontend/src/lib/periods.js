import {ledgerDate,validAmount} from './account'
import {dayPlan,mondayOf,shift,ledgerSlice,dateRange} from './digest'
import {formatINR as money} from './utils'
import {tr} from './i18n'

export function reportIntent(text){
  const q=text.trim().toLowerCase()
  // Narrow vocabulary so a bill, named category, plan or log never becomes a generic total.
  if(q.length>128||/[₹\d]/.test(q.replace('7 days','days'))||
    /\b(add|set|remind|paid|log|record|buy|create|plan a|every|how to|why|compare|vs|for|on|by|food|travel|rent|lunch|salary|shopping|category|categories|limit change)\b/.test(q))return
  if(/^(weekly|monthly|this week|this month|last week|last month|today|tdy|yesterday|tomorrow|tmrw|இன்று|நாளை)[?!. ]*$/.test(q)||
    /\b(spent|spend|spending|expenses?|income|balance|saved|savings?|budget|targets?|goals?|summary|report|total|earnings?|earned|overview|selavu|varavu|evlo|evalo|reminders?)\b|செலவு|வரவு|இலக்கு|சுருக்கம்/.test(q)){
    if(/\b(tomorrow|tmrw|tmr|tmw|naalaiku|nalaiku|naalai)\b|நாளை/.test(q))return 'Tomorrow'
    if(/\b(yesterday|yday|nethu)\b|நேற்று/.test(q))return 'Yesterday'
    if(/\b(today|tdy|innaiku|inniku|indru)\b|இன்று|இன்றைய/.test(q))return 'Today'
    if(/last week|previous week|கடந்த வார/.test(q))return 'Last week'
    if(/last month|previous month|கடந்த மாத/.test(q))return 'Last month'
    if(/last 7 days|past 7 days/.test(q))return 'Last 7 days'
    if(/\b(week|weekly|vaaram)\b|வார/.test(q))return 'This week'
    if(/\b(month|monthly|maasam)\b|மாத/.test(q))return 'This month'
  }
}

// Extract only the categories shown in Money. Named merchants and arbitrary
// subcategories should not receive an unrelated total for the whole period.
export function categoryIntent(text){
  const q=text.toLowerCase().trim()
  if(/[₹\d]/.test(q)||/\b(create|change|plan|add|set|log|record|remind|budget|limit|goal|buy|compare|vs|paid|income|target|reduce|save)\b/.test(q))return
  const matches=q.match(/\b(food|transport|shopping|bills|health|entertainment|education|groceries|other|categories|category|breakdown)\b/g)
  if(!matches?.length)return
  const category=matches.filter(k=>!['category','categories','breakdown'].includes(k))
  if(category.length>1||(!category.length&&!/category|categories|breakdown/.test(q)))return
  const scope=matches.reduce((s,k)=>s.replace(k,' '),q).replace(/\b(for|on|by)\b/g,' ')
  if(!/\b(spent|spend|spending|expenses?|selavu|evlo|evalo|total|breakdown|category|categories)\b|செலவு/.test(q))return
  const period=reportIntent(scope+' expenses')
  if(period&&period!=='Tomorrow')return {period,category:category[0]}
}

export async function periodReport(api,phone,period,lang,filter){
  const h=await api.home()
  const today=h?.routine?.today
  if(!today||!Array.isArray(h.daily))throw Error('Missing ledger')
  const monday=mondayOf(today)
  const first=today.slice(0,8)+'01'
  const budget=validAmount(h.daily_budget)?Math.round(h.daily_budget*100):0
  const ta=lang==='ta'
  if(period==='Tomorrow'){
    const {date:day,goals,target,bills,reminders}=dayPlan(h,1)
    const lines=['**'+tr(period,lang)+' · '+day+' IST**', budget?(ta?'செலவு வரம்பு ':'Spending limit ')+money(budget/100):(ta?'தினசரி வரம்பு இல்லை':'No daily budget set')]
    if(goals.length)lines.push(ta?'இன்று மேலும் சேமிக்காவிட்டால், நாளை முதல் தினமும்':'Daily from tomorrow if savings stay unchanged today')
    for(const g of goals)lines.push(g.name+' · '+(g.perDay?money(g.perDay):(ta?'தேதியைச் சரிபார்க்கவும்':'Review deadline')))
    if(!goals.length)lines.push(ta?'சேமிப்பு இலக்கு இல்லை':'No active savings target.')
    if(target&&goals.length>1)lines.push((ta?'தேதியுள்ள இலக்குகளுக்கு மொத்தம் ':'Combined daily target for dated goals ')+money(target))
    if(bills.length)lines.push((ta?'நாளை செலுத்த வேண்டியவை ':'Bills due tomorrow ')+bills.map(b=>b.name+' '+money(b.amount)).join(', '))
    const due=reminders.map(r=>String(r.time||'').slice(0,5)+' '+r.title).sort()
    lines.push((ta?'நினைவூட்டல்கள் ':'Reminders ')+due.length,...due)
    return lines.join('\n')
  }
  const [start,end]={
    Today:[today,today],Yesterday:[shift(today,-1),shift(today,-1)],
    'This week':[monday,today],'Last week':[shift(monday,-7),shift(monday,-1)],
    'Last 7 days':[shift(today,-6),today],'This month':[first,today],
    'Last month':[shift(first,-1).slice(0,8)+'01',shift(first,-1)]
  }[period]
  if(filter){
    const data=ledgerSlice(await dateRange(api,phone,start,end),start,end)
    const items=data.categories.filter(c=>!filter.category||c.name.toLowerCase()===filter.category)
    const lines=['**'+tr(period,lang)+' · '+start+(start===end?'':' – '+end)+' IST**']
    if(!items.length)lines.push((ta?'செலவு பதிவுகள் இல்லை':'No spending logged')+(filter.category?' · '+filter.category:''))
    else for(const item of items)lines.push(item.name+' · '+money(item.amount))
    if(!filter.category&&items.length)lines.push(tr('Spent',lang)+' '+money(data.spent))
    return lines.join('\n')
  }
  let rows=h.daily
  if(start<first && start<shift(today,-6)){
    const older=await api.monthTransactions(phone,new Date(start+'T06:00:00Z'))
    rows=[...rows.filter(r=>r.date>=first),...older.filter(r=>validAmount(r.amount)).map(r=>({
      date:ledgerDate(r.created_at),type:r.type,paise:Math.round(r.amount*100)
    }))]
  }
  let income=0,spent=0
  for(const row of rows){
    if(!row.date||row.date<start||row.date>end||!Number.isSafeInteger(row.paise)||row.paise<=0)continue
    if(row.type==='income')income+=row.paise
    if(row.type==='expense')spent+=row.paise
  }
  const lines=['**'+tr(period,lang)+' · '+start+(start===end?'':' – '+end)+' IST**']
  if(!income&&!spent)lines.push(ta?'இந்த நாட்களில் பதிவுகள் இல்லை.':'No income or spending logged for this period.')
  else lines.push(tr('Spent',lang)+' '+money(spent/100)+' · '+tr('Income',lang)+' '+money(income/100),
    (ta?'வரவு − செலவு ':'Income minus spending ')+(income<spent?'−':'')+money(Math.abs(income-spent)/100))
  if(period==='Today'&&budget)lines.push((spent>budget?tr('Over budget by',lang):ta?'மீதமுள்ள தொகை':'Budget left')+' '+money(Math.abs(budget-spent)/100))
  return lines.join('\n')
}
