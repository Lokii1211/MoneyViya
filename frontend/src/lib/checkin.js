import {ledgerDate} from './account'

export function streakDays(entries,now=new Date()){
  const days=new Set(entries.map(c=>c.checked_date))
  let count=0
  for(let i=0;i<=days.size;i++){
    if(days.has(ledgerDate(new Date(+now-i*86400000))))count++
    else if(i)break
  }
  return count
}
export function logCoverage(d){
  return (['water_glasses','steps','calories','sleep_hours'].filter(k=>Number(d[k])>0).length+(validLog('mood',d.mood)?1:0))*20
}
export function validLog(field,value){
  if(field==='mood')return ['great','good','okay','low','sad'].includes(value)
  if(!Number.isFinite(value)||value<0)return false
  if(field==='sleep_hours')return value<=24
  if(field==='weight')return value>0
  return ['heart_rate','steps','calories','water_glasses'].includes(field)&&Number.isSafeInteger(value)&&value<2147483648&&(field!=='heart_rate'||value>0)
}
export function dueOn(r,key){
  if(!r.enabled)return false
  const d=new Date(key+'T12:00:00Z')
  if(r.freq==='weekly')return r.weekday===d.toLocaleDateString('en-US',{weekday:'long',timeZone:'UTC'})
  if(r.freq==='monthly')return Math.min(Number(r.month_date)||1,new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate())===d.getUTCDate()
  return r.freq==='daily'||(r.freq==='once'&&r.fire_date===key)
}

export function nextReminder(r,now=new Date()){
  if(!r.enabled||!/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(r.time))return null
  if(r.freq==='once'){
    const when=new Date(r.fire_date+'T'+r.time)
    return when>now?when:null
  }
  const [h,m]=r.time.split(':').map(Number)
  const when=new Date(now)
  when.setHours(h,m,0,0)
  for(let i=0;i<=31;i++){
    const date=[when.getFullYear(),String(when.getMonth()+1).padStart(2,'0'),String(when.getDate()).padStart(2,'0')].join('-')
    if(when>now&&dueOn(r,date))return when
    when.setDate(when.getDate()+1)
  }
  return null
}

export function budgetUsage(spent,budget){
  const used=Math.round(spent*100),limit=Math.round(budget*100)
  const pct=limit>0?Math.round(used*100/limit):null
  return {pct,over:limit>0&&used>limit,remaining:limit>0?(limit-used)/100:null,
    width:Math.min(100,pct??0)}
}

// Local calendar times follow the device, matching the Reminders form.
// BYSETPOS picks the last valid day up to the requested day (31 -> Feb 28/29).
export function reminderCalendar(r,now=new Date()){
  const when=nextReminder(r,now)
  if(!when||!r.id||!/^[A-Za-z0-9_-]{1,50}$/.test(String(r.id)))throw Error('No next alert')
  const pad=n=>String(n).padStart(2,'0')
  const start=when.getFullYear()+pad(when.getMonth()+1)+pad(when.getDate())+'T'+pad(when.getHours())+pad(when.getMinutes())+'00'
  const rule=[]
  if(r.freq==='daily')rule.push('RRULE:FREQ=DAILY')
  if(r.freq==='weekly')rule.push('RRULE:FREQ=WEEKLY;BYDAY='+['SU','MO','TU','WE','TH','FR','SA'][when.getDay()])
  if(r.freq==='monthly'){
    const day=Number(r.month_date)
    if(!Number.isInteger(day)||day<1||day>31)throw Error('Invalid day')
    const matches=Array.from({length:Math.max(1,day-27)},(_,i)=>Math.min(day,28)+i).join(',')
    rule.push('RRULE:FREQ=MONTHLY;BYMONTHDAY='+matches+(day>28?';BYSETPOS=-1':''))
  }
  const stamp=now.toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Viya//Reminders//EN','BEGIN:VEVENT',
    'UID:'+r.id+'@heyviya.vercel.app','DTSTAMP:'+stamp,'DTSTART:'+start,'DURATION:PT5M',
    ...rule,'SUMMARY:Viya reminder','DESCRIPTION:Open Viya to review your reminder.',
    'URL:https://heyviya.vercel.app/reminders','BEGIN:VALARM','TRIGGER:PT0M','ACTION:DISPLAY',
    'DESCRIPTION:Viya reminder','END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n')
}

export function downloadCalendar(content,name){
  const url=URL.createObjectURL(new Blob([content],{type:'text/calendar;charset=utf-8'}))
  const link=document.createElement('a')
  link.download=name
  link.href=url
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
