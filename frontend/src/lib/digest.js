import {ledgerDate,validAmount} from './account'
import {homeSummary,goalPlan} from './rhythm'
import {dueOn} from './checkin'

export const shift=(key,n)=>new Date(Date.parse(key)+86400000*n).toISOString().slice(0,10)
export const mondayOf=key=>shift(key,-((new Date(key).getUTCDay()+6)%7))

export function dayPlan(snapshot,offset=0){
  const today=snapshot.routine.today
  const date=shift(today,offset)
  const {todaySpent}=homeSummary(snapshot)
  const spent=offset===0?todaySpent:0
  const limit=validAmount(snapshot.daily_budget)?Number(snapshot.daily_budget):null
  const bills=(snapshot.bills||[]).filter(b=>b.status!=='paid' && b.due_date && b.due_date<=date && (!offset||b.due_date===date))
    .sort((a,b)=>a.due_date.localeCompare(b.due_date))
  const reminders=(snapshot.reminders||[]).filter(r=>dueOn(r,date)).sort((a,b)=>String(a.time).localeCompare(String(b.time)))
  const goals=(snapshot.goals||[]).filter(g=>!g.status||g.status==='active').map(g=>({
    ...g,...goalPlan(g,date)
  })).filter(g=>g.remaining>0)
  const paced=goals.filter(g=>g.perDay!=null)
  const target= paced.length ? paced.reduce((n,g)=>n+Math.round(g.perDay*100),0)/100 : null
  const habits=snapshot.habits||[]
  return {date,limit,spent,left:limit===null?null:(Math.round(limit*100)-Math.round(spent*100))/100,
    goals,target,bills,reminders,done:offset?0:habits.filter(h=>h.done).length,total:habits.length}
}

export function categoryName(value){
  const label=String(value||'').replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u,'').trim().toLowerCase()
  return label?label[0].toUpperCase()+label.slice(1):'Other'
}

export function ledgerSlice(rows,start,end){
  let income=0,expense=0
  const categories=new Map(),days=new Map()
  for(const row of rows){
    if(!validAmount(row.amount)||!row.created_at||!Number.isFinite(Date.parse(row.created_at)))continue
    const date=ledgerDate(row.created_at)
    if(date<start||date>end)continue
    const amount=Math.round(Number(row.amount)*100)
    if(row.type==='income')income+=amount
    if(row.type!=='expense')continue
    expense+=amount
    const key=categoryName(row.category)
    categories.set(key,(categories.get(key)||0)+amount)
    days.set(date,(days.get(date)||0)+amount)
  }
  return {start,end,spent:expense/100,income:income/100,net:(income-expense)/100,days,
    categories:[...categories].sort((a,b)=>b[1]-a[1]).map(([name,paise])=>({name,amount:paise/100}))}
}

export function weekComparison(rows,today){
  const start=mondayOf(today)
  const current=ledgerSlice(rows,start,today)
  const previous=ledgerSlice(rows,shift(start,-7),shift(today,-7))
  const change=previous.spent>0&&current.spent>0?Math.round((current.spent/previous.spent-1)*100):null
  const bars=Array.from({length:7},(_,i)=>{
    const date=shift(start,i)
    return {date,amount:date>today?null:(current.days.get(date)||0)/100,
      previous:(previous.days.get(shift(date,-7))||0)/100}
  })
  return {current,previous,bars,change}
}

export function billWindow(bills,today,days=2){
  const end=shift(today,days)
  const upcoming=bills.filter(b=>b.status!=='paid'&&b.due_date&&b.due_date<=end)
  return {upcoming,late:upcoming.filter(b=>b.due_date<today)}
}

export function dateRange(api,phone,start,end){
  // Postgres stores the timestamp as UTC. The upper bound is exclusive.
  const midnight=key=>new Date(key+'T00:00:00+05:30').toISOString()
  return api.transactionRange(phone,midnight(start),midnight(shift(end,1)))
}

export function habitDays(entries,habits,today){
  const valid=new Set(habits.map(h=>String(h.id)))
  const counts=new Map()
  for(const r of entries){
    if(!valid.has(String(r.habit_id))||r.status && r.status!=='done')continue
    if(!counts.has(r.checked_date))counts.set(r.checked_date,new Set())
    counts.get(r.checked_date).add(String(r.habit_id))
  }
  return Array.from({length:7},(_,i)=>{
    const date=shift(today,i-6)
    return {date,ids:Array.from(counts.get(date)||[])}
  })
}
