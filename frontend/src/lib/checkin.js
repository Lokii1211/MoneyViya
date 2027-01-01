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
