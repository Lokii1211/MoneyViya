import {useState,useEffect} from 'react'
import {Link} from 'react-router-dom'
import {ArrowLeft, ArrowUpRight, Share2, RefreshCw, CalendarDays, CheckCircle2, Circle} from 'lucide-react'
import {getLang,tr} from '../lib/i18n'
import {ledgerDate} from '../lib/account'
import {shareInvite} from '../lib/rhythm'
import './Digest.css'

export const local=(en,ta)=>getLang()==='ta'?ta:en
export const label=(date,weekday=false)=>new Date(date+'T12:00:00Z').toLocaleDateString(getLang()+'-IN',
  {timeZone:'Asia/Kolkata',...(weekday?{weekday:'short'}:{day:'numeric',month:'short'})})

export function useDigest(phone,fetchData){
  const [version,setVersion]=useState(0)
  const [day,setDay]=useState(()=>ledgerDate(new Date()))
  const [result,setResult]=useState({})
  useEffect(()=>{
    const tick=()=>setDay(ledgerDate(new Date()))
    window.addEventListener('focus',tick)
    const id=setInterval(tick,30000)
    return ()=>{clearInterval(id);window.removeEventListener('focus',tick)}
  },[])
  useEffect(()=>{
    if(!phone)return
    let current=true
    setResult({})
    fetchData(phone,day).then(data=>{if(current)setResult({data,phone})})
      .catch(()=>{if(current)setResult({failed:true,phone})})
    return ()=>{current=false}
  },[phone,day,version,fetchData])
  return {data:result.phone===phone?result.data:null,failed:result.failed,refresh:()=>setVersion(n=>n+1)}
}

export function Digest({title,state,children}){
  return <section className="page digest">
    <header>
      <Link to="/" aria-label={tr('Home')}><ArrowLeft size={20}/></Link>
      <h1>{title}</h1>
      <button aria-label={local('Refresh','புதுப்பி')} onClick={state.refresh}><RefreshCw size={18}/></button>
    </header>
    {state.failed?<div role="alert">{local('Could not load your entries.','பதிவுகளைப் பெற முடியவில்லை.')} <button className="btn-secondary" onClick={state.refresh}>{tr('Retry')}</button></div>
      :state.data?children:<div className="skeleton digest-loader" role="status" aria-label="Loading"/>}
  </section>
}

export function Jump({to,title,value,sub,done}){
  return <Link to={to} className="dg-row">
    {done!==undefined&&(done?<CheckCircle2 size={18}/>:<Circle size={18}/>)}
    <span>{title}{sub&&<small>{sub}</small>}</span>
    {value!=null&&<strong>{value}</strong>}
    <ArrowUpRight size={16}/>
  </Link>
}

export function DigestActions({daily=false}){
  const [message,setMessage]=useState('')
  return <>
    <div className="dg-actions">
      <Link to={daily?'/weekly-report':'/morning-brief'}><CalendarDays size={17}/>{tr(daily?'Weekly Report':'Daily Brief')}</Link>
      <button onClick={async()=>setMessage(await shareInvite())}><Share2 size={17}/>{tr('Invite a friend')}</button>
    </div>
    <small role="status">{message||local('The challenge link contains no balances or entries.','அழைப்பில் உங்கள் பண விவரங்கள் பகிரப்படாது.')}</small>
  </>
}
