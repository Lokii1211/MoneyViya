import {tr} from '../lib/i18n'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, Bell, Plus, RotateCcw } from 'lucide-react'
import { api } from '../lib/supabase'
import { checkinWeek, ledgerLabel } from '../lib/account'
import { formatINR } from '../lib/utils'
import { android } from '../lib/platform'

import { challenges } from '../lib/rhythm'
import './Rhythm.css'
export default function DailyCheck({week, available, recent, initial, budget}) {
  const nav = useNavigate()
  const [profile,setProfile] = useState(initial)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const date = week.days[6].date
  const {days,completed,today} = checkinWeek(week,profile?.noSpend)
  const last = recent.find(t => t.type === 'expense' && Number(t.amount)>0)
  const targets=challenges(week,profile?.noSpend,budget)
  const next=targets.find(t=>t.count<t.target) || targets[2]
  async function mark(){
    if(busy) return
    setBusy(true)
    setError('')
    try {
      const result = await api.routine(today==='open' ? 'no_spend' : 'undo',date)
      setProfile(result)
      if(today==='open' && !result.noSpend.includes(date)) setError('A purchase is already recorded. Refresh your totals.')
    } catch {setError('Check-in not saved. Refresh and try again.')}
    finally {setBusy(false)}
  }
  return <section className="card rhythm" aria-label="Weekly spending and daily check-ins" style={{marginBottom:16}}>
    <div style={{display:'flex',justifyContent:'space-between',gap:8,alignItems:'center'}}>
      <div><div className="body-s text-secondary">{tr("Last 7 days · IST")}</div>
        <strong style={{fontSize:20}}>{available ? (week.active || completed ? formatINR(week.spent)+' '+tr('recorded') : tr('Start your week')) : 'Log a purchase'}</strong>
      </div>
      <button className="btn-primary" onClick={()=>nav('/expenses?add=1')}><Plus size={16}/> {tr("Add")}</button>
    </div>
    {available && <div style={{display:'grid',gridTemplateColumns:'repeat(7,1fr)',gap:5,marginBlock:16}}>
      {days.map(d=><div key={d.date} aria-label={ledgerLabel(d.date)+' · '+(d.paise ? formatINR(d.paise/100) : d.status)}
        style={{textAlign:'center',fontSize:12,fontWeight:600}}>
        <div data-day-state={d.status} style={{borderRadius:11,display:'grid',placeItems:'center',height:34,marginBottom:4,
          background:d.status==='open'?'var(--bg-secondary)':d.paise?'#00654d':'#c7f4de',
          color:d.status==='open'?'var(--text)':d.paise?'#fff':'#064735',
          border:d.date===date?'2px solid var(--primary)':'1px solid var(--border)'}}>
          {d.paise ? <Check size={16}/> : d.status==='no spend' ? '₹0' : '·'}
        </div>{Number(d.date.slice(-2))}
      </div>)}
    </div>}
    {available && profile && <div className="body-s text-secondary" aria-live="polite">
      {completed}/7 {tr("days tracked")} · {tr(today==='logged'?'Expense logged today':today==='open'?'Anything spent today?':'No spend today')}
    </div>}
    {!available && <p>Weekly history unavailable.</p>}
    <div style={{display:'flex',flexWrap:'wrap',gap:8,marginTop:12}}>
      {today!=='logged' && profile && <button className="btn-secondary btn-sm" disabled={busy} onClick={mark}>
        {tr(busy?'Saving…':today==='open'?'No spend today':'Undo ₹0 check-in')}</button>}
      {last && <button className="btn-secondary btn-sm" onClick={()=>nav('/expenses?add=1',{state:{repeat:{amount:last.amount,category:last.category}}})}>
        <RotateCcw size={14}/> Repeat {formatINR(last.amount)}</button>}
      <button className="btn-secondary btn-sm" onClick={()=>nav('/premium')}>{tr("Compare weeks →")}</button>
      {android && <button className="btn-secondary btn-sm" onClick={()=>nav('/notification-settings')}><Bell size={14}/> Reminder</button>}
    </div>
    <button className="rhythm-link" onClick={()=>nav('/challenges')}>
      <span>{tr(next.name)} · {Math.min(next.count,next.target)}/{next.target}</span>
      <span>{tr("Challenges ↗")}</span>
    </button>
    {error && <p role="alert">{error} <button className="btn-secondary btn-sm" onClick={()=>location.reload()}>Refresh</button></p>}
  </section>
}
