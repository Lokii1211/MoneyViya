import { ledgerDate, lastWeek, checkinWeek } from './account'

export function homeSummary(snapshot, now=new Date()){
  const today=snapshot?.routine?.today || ledgerDate(now)
  const week=lastWeek([],new Date(today+'T06:30:00Z'))
  let earned=0, spent=0, count=0
  for(const row of snapshot?.daily || []){
    if(!Number.isSafeInteger(row.paise) || row.paise<=0 || row.date>today)continue
    const day=week.days.find(d=>d.date===row.date)
    if(day && row.type==='expense')day.paise+=row.paise
    if(row.date.slice(0,7)!==today.slice(0,7))continue
    if(row.type==='income')earned+=row.paise
    if(row.type==='expense'){spent+=row.paise;count++}
  }
  week.spent=week.days.reduce((sum,d)=>sum+d.paise,0)/100
  week.active=week.days.filter(d=>d.paise>0).length
  return {week,income:earned/100,expense:spent/100,todaySpent:week.days[6].paise/100,
    savings:(earned-spent)/100,hasPurchases:count>0}
}

export function challenges(week,noSpend,budget){
  const {days,completed}=checkinWeek(week,noSpend)
  const within=days.filter(d=>Number(budget)>0 && d.status!=='open' && d.paise<=Math.round(budget*100)).length
  let streak=0
  for(const d of days.slice().reverse()){
    if(d.status==='open')break
    streak++
  }
  return [
    {name:'First three',count:completed,target:3,detail:'Check in on three days this week.'},
    {name:'Stay in range',count:within,target:5,detail:Number(budget)>0?'Track five days within your current daily limit.':'Set a daily budget to start this challenge.'},
    {name:'Full week',count:streak,target:7,detail:'Check in seven days in a row, including today.'},
  ]
}
export function goalPlan(goal, today=ledgerDate(new Date())){
  const target=Math.round(Number(goal.target_amount)*100)
  const saved=Math.round(Number(goal.current_amount)*100)
  const left=Math.max(0,target-saved)
  const days=goal.deadline ? (Date.parse(goal.deadline)-Date.parse(today))/86400000+1 : null
  return {remaining:left/100,days,perDay:days>0?Math.ceil(left/days)/100:null,
    percent:target>0 ? Math.min(100, Math.floor(saved*100/target)) : 0}
}
export function challengeInvite(){
  return {title:'Viya · Seven days',text:'Join me for a week of tracking. Log one purchase or mark a no-spend day. Our money details stay separate.',
    url:'https://heyviya.vercel.app/seven-day-challenge.html?utm_source=friend&utm_medium=share'}
}
export async function shareInvite(invite=challengeInvite()){
  try {
    if(navigator.share){await navigator.share(invite);return ''}
    await navigator.clipboard.writeText(invite.text+' '+invite.url)
    return 'Invite copied.'
  } catch(e){return e.name==='AbortError'?'':invite.url}
}
