import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Bell } from 'lucide-react'
import { android } from '../lib/platform'
import { dailyTime, cancelDaily, setDaily } from '../lib/dailyReminder'

export default function NotificationSettings() {
  const nav=useNavigate()
  const [time, setTime]=useState('20:30')
  const [saved, setSaved]=useState('')
  const [busy, setBusy]=useState(android)
  const [message, setMessage]=useState('')
  useEffect(()=>{
    if (!android) return
    dailyTime().then(t=>{setSaved(t); if(t)setTime(t)})
      .catch(()=>setMessage('Could not check Android reminders.')).finally(()=>setBusy(false))
  },[])
  async function save(enabled) {
    setBusy(true)
    try {
      if(enabled) await setDaily(time)
      else await cancelDaily()
      setSaved(enabled ? time : '')
      setMessage(enabled ? 'Daily reminder saved on this phone.' : 'Reminder turned off.')
    } catch(e) {setMessage(e.message);setSaved(await dailyTime().catch(()=>''))}
    finally {setBusy(false)}
  }
  return <main className="page">
    <button className="back-btn" onClick={()=>nav('/settings')} aria-label="Settings"><ArrowLeft size={20}/></button>
    <section className="card" style={{marginTop:18}}>
      <Bell/><h2>Daily check-in</h2>
      <p style={{marginBlock:16}}>Take a minute to check your goals, habits and daily spending. Your balance stays off the lock screen.</p>
      {android ? <>
        <label>Reminder time on this phone<input className="form-input" type="time" value={time} onChange={e=>setTime(e.target.value)}/></label>
        <p style={{marginBlock:14}}> {saved ? 'Scheduled around '+saved : 'Currently off'} · Android may delay alerts to save battery. Signing out turns this reminder off.</p>
        <button className="btn-primary" disabled={busy || !time} onClick={()=>save(true)}>{saved?'Change time':'Enable reminder'}</button>
        {saved && <button className="btn-secondary" disabled={busy} onClick={()=>save(false)}>Turn off</button>}
        <p role="status">{message}</p>
      </> : <>
        <p>Device reminders are available in the Android build. You can join the testing list here.</p>
        <button style={{marginTop:14}} className="btn-primary" onClick={()=>nav('/android-beta')}>Android testing</button>
      </>}
    </section>
  </main>
}
