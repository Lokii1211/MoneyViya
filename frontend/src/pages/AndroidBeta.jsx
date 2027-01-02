import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Smartphone, CheckCircle } from 'lucide-react'
import { useApp } from '../lib/store'
import { api } from '../lib/supabase'
import { useDocumentMeta } from '../lib/useDocumentMeta'

export default function AndroidBeta() {
  useDocumentMeta({title:'Test Viya for Android | Daily expense tracker for India',description:'Join the Android tester list. Try a daily check-in, mark no-spend days and compare your week in rupees.',path:'/android-beta'})
  const { isLoggedIn } = useApp()
  const [joined,setJoined] = useState(null)
  const [email,setEmail] = useState('')
  const [consent,setConsent] = useState(false)
  const [busy,setBusy] = useState(false)
  const [message,setMessage] = useState('')
  useEffect(()=>{
    if(!isLoggedIn) return
    let active=true
    api.routine().then(r=>{if(active)setJoined(r.joined)}).catch(()=>{if(active)setMessage('Could not load your status. Please refresh.')})
    return ()=>{active=false}
  },[isLoggedIn])
  async function share() {
    const url = 'https://heyviya.vercel.app/android-beta?utm_source=friend&utm_medium=share'
    try {
      if(navigator.share) await navigator.share({title:'Test Viya for Android',text:'Try a daily expense check-in and compare weeks with Viya.',url})
      else {await navigator.clipboard.writeText(url);setMessage('Public link copied. Your account details stay private.')}
    } catch(e) {if(e.name!=='AbortError')setMessage('Share this link: '+url)}
  }
  async function save(e) {
    e.preventDefault()
    if(busy || joined===null || (!joined && !consent))return
    setBusy(true)
    try {
      const result=await api.routine(joined?'leave':'join',joined?undefined:email.trim(),consent)
      setJoined(result.joined)
      setEmail('');setConsent(false)
      setMessage(result.joined?'Saved. You can withdraw at any time.':'Your beta email was removed.')
    } catch {setMessage('Could not save this change. Check the address and try again.')}
    finally {setBusy(false)}
  }
  return <main id="beta-page" style={{maxWidth:620,margin:'auto',padding:'24px 20px 110px',lineHeight:1.6,color:'var(--text)'}}>
    <Link to="/" style={{color:'inherit',fontWeight:700}}><img src="/logo-48.png?v=510" alt="" width="32" height="32" style={{borderRadius:9,verticalAlign:"middle",marginRight:8}}/>Viya</Link>
    <section className="card" style={{marginTop:18,padding:24}}>
      <Smartphone size={30}/><h1 style={{lineHeight:1.15,margin:'10px 0 16px'}}>Test Viya for Android</h1>
      <p>Spent ₹40 on tea? Log it. Spent nothing? Mark a no-spend day. See the last seven days together and choose a daily reminder.</p>
      <p style={{marginBlock:16}}>We’re recruiting testers in India. The Play Store test has not opened yet. Joining this list is free and does not enrol you in Google Play.</p>
      {!isLoggedIn ? <>
        <Link className="btn-primary" to="/auth?mode=register&next=beta">Create account to join</Link>
        <Link className="btn-secondary" style={{marginTop:12}} to="/auth?next=beta">Already using Viya? Sign in</Link>
      </> : joined!==null && <form onSubmit={save}>
        {joined ? <h3><CheckCircle size={18}/> You’re on the tester list</h3> : <>
          <label>Email used for Google Play<input className="form-input" maxLength={254} type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label>
          <label style={{display:'flex',alignItems:'flex-start',gap:10,marginBlock:16,fontSize:14}}><input type="checkbox" required checked={consent} onChange={e=>setConsent(e.target.checked)} style={{width:20,height:20,flexShrink:0}}/>I agree to Viya storing my email and using it only to invite me to the Android test through Google Play. I can remove it here.</label>
        </>}
        <button className={joined?'btn-secondary':'btn-primary'} style={{marginTop:10}} disabled={busy}>{busy?'Saving…':joined?'Leave tester list':'Join tester list'}</button>
      </form>}
      <button className="btn-secondary" style={{marginTop:14}} onClick={share}>Share tester link</button>
      <p role="status" style={{marginBlock:12,overflowWrap:'anywhere'}}>{message}</p>
      <Link to="/privacy" style={{color:'inherit'}}>Privacy and deletion</Link>
    </section>
  </main>
}
