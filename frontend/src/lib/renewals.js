import {ledgerDate,validAmount} from './account'
import {shift,categoryName} from './digest'

const cycles={weekly:52,monthly:12,yearly:1}
const paise=n=>Math.round(Number(n)*100)
const normalize=s=>String(s||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase()

export function calendarDay(value){
  return typeof value==='string' && /^(?:19|20|21)\d\d-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) && shift(value,0)===value
}

export function daysUntil(value,today=ledgerDate(new Date())){
  return calendarDay(value)?(Date.parse(value)-Date.parse(today))/86400000:null
}

export function nextDue(bill){
  if(!calendarDay(bill.due_date)||!Object.hasOwn(cycles,bill.frequency))return null
  if(bill.frequency==='weekly')return shift(bill.due_date,7)
  const [year,month,day]=bill.due_date.split('-').map(Number)
  const anchor=Number(/^viya-day:(\d{1,2})$/.exec(bill.notes)?.[1])||day
  const next=month-1+(bill.frequency==='yearly'?12:1)
  const last=new Date(Date.UTC(year,next+1,0)).getUTCDate()
  return new Date(Date.UTC(year,next,Math.min(last,anchor))).toISOString().slice(0,10)
}

export function tracked(b){
  return b.bill_type==='subscription'&&['pending','overdue'].includes(b.status)&&
    validAmount(b.amount)&&Object.hasOwn(cycles,b.frequency)
}

export function renewalSummary(bills,today){
  const active=bills.filter(tracked).sort((a,b)=>(a.due_date||'z').localeCompare(b.due_date||'z'))
  let year=0,soon=0,late=0
  for(const bill of active){
    const amount=paise(bill.amount)
    year+=amount*cycles[bill.frequency]
    const days=daysUntil(bill.due_date,today)
    if(days<0)late+=amount
    if(days!==null&&days>=0&&days<7)soon+=amount
  }
  if(!Number.isSafeInteger(year))throw Error('Totals exceed precision')
  return {active,year:year/100,month:Math.round(year/12)/100,soon:soon/100,late:late/100}
}

export function similarPlan(bills,plan){
  return bills.some(b=>tracked(b)&&normalize(b.name)===normalize(plan.name)&&
    paise(b.amount)===paise(plan.amount)&&b.frequency===plan.frequency)
}

export function suggestions(rows,bills,today){
  const first=shift(today,-119)
  const groups=new Map()
  for(const row of rows){
    if(row.type!=='expense'||!validAmount(row.amount)||!row.created_at||!Number.isFinite(Date.parse(row.created_at)))continue
    const d=ledgerDate(row.created_at)
    if(d<first||d>today)continue
    const name=String(row.merchant_normalized||row.merchant||row.description||'').trim()
    const key=normalize(name)
    if(key.length<3||key.length>60||!/\p{L}/u.test(key)||/\d{7}|@|https?:/i.test(key)||
      key===normalize(categoryName(row.category))||/^(food|rent|coffee|tea|lunch|dinner|grocery|groceries|cash|upi|other|expense|transfer|bill|subscription|payment|shopping|auto|petrol|health|recharge|transport|bills|entertainment|education|உணவு|செலவு|மற்றவை)$/i.test(key))continue
    const group=key+'#'+paise(row.amount)
    if(!groups.has(group))groups.set(group,{name,amount:Number(row.amount),dates:new Set()})
    groups.get(group).dates.add(d)
  }
  const matches=[]
  for(const {name,amount,dates} of groups.values()){
    if(dates.size<3)continue
    const recent=Array.from(dates).sort().slice(-3)
    const gaps=recent.slice(1).map((d,i)=>daysUntil(d,recent[i]))
    const frequency=gaps.every(g=>g===7)?'weekly':gaps.every(g=>g>=27&&g<=32)?'monthly':null
    if(!frequency)continue
    const anchor=Math.max(...recent.map(d=>Number(d.slice(-2))))
    const notes='viya-day:'+anchor
    const due_date=nextDue({frequency,due_date:recent[2],notes})
    const plan={name,amount,frequency,due_date,notes,dates:recent}
    if(due_date>=today&&!similarPlan(bills,plan))matches.push(plan)
  }
  return matches.sort((a,b)=>a.due_date.localeCompare(b.due_date)||b.amount-a.amount)
}

export function possibleDuplicate(rows,kind,amount,category,note,today){
  const memo=normalize(note)
  return rows.find(r=>{
    if(r.type!==kind||!validAmount(r.amount)||paise(r.amount)!==paise(amount)||!r.created_at||
      !Number.isFinite(Date.parse(r.created_at))||ledgerDate(r.created_at)!==today)return false
    const previous=normalize(r.description||r.merchant)
    return memo&&memo===previous||categoryName(r.category)===categoryName(category)&&(!memo||!previous)
  })
}

export function renewalQuestion(text){
  return /^(?:(?:show|list|what are|when are|upcoming|next|my|me|en|ennoda|monthly|weekly|this week|என்)\s+)*(?:subscriptions?|renewals?|recurring (?:payments|bills|charges)|சந்தாக்கள்|சந்தா)(?:\s+(?:due|this week|evlo|eppo|list|எப்போது|எவ்வளவு|வரவு))?[ .!?]*$/i.test(text.trim())
}
