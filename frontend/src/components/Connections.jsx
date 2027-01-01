import {useEffect,useState,useRef} from 'react'
import {Link} from 'react-router-dom'
import {ArrowLeft,Users,Share2,Receipt} from 'lucide-react'
import {useApp} from '../lib/store'
import {api} from '../lib/supabase'
import {cleanPhone} from '../lib/account'
import {person} from '../lib/connections'
import {tr} from '../lib/i18n'
import {shareInvite} from '../lib/rhythm'

export default function Connections({family=false}){
  const {phone}=useApp()
  const [rows,setRows]=useState([])
  const [number,setNumber]=useState('')
  const [busy,setBusy]=useState(true)
  const [review,setReview]=useState(false)
  const [notice,setNotice]=useState('')
  const [remove,setRemove]=useState(null)
  const [failed,setFailed]=useState(false)
  const seq=useRef(0)
  async function refresh(){
    const id=++seq.current
    setBusy(true)
    try{
      const [outgoing,incoming]=await Promise.all([api.getFamilyConnections(phone),api.getFamilyInvitesReceived(phone)])
      if(seq.current!==id)return
      setRows([...outgoing,...incoming].map(r=>({...r,...person(r,phone)}))
        .filter(r=>r.family===family && ['pending','accepted'].includes(r.status)))
      setFailed(false)
    }catch{if(seq.current===id)setFailed(true)}
    finally{if(seq.current===id)setBusy(false)}
  }
  useEffect(()=>{setRows([]);refresh();return ()=>{seq.current++}},[phone,family])
  const target=cleanPhone(number)
  async function change(run,msg){
    if(busy)return
    setBusy(true)
    try{
      if(!await run())throw Error()
      setNotice(msg);setReview(false);setNumber('');setRemove(null)
    }catch{setNotice('Could not update. Check your connections before retrying.')}
    await refresh()
  }
  function invite(e){
    e.preventDefault()
    if(!target||target===phone||!/^[+\d ()-]+$/.test(number))return setNotice('Enter another person’s 10-digit number.')
    if(rows.some(r=>r.phone===target))return setNotice('Already connected or waiting for a reply.')
    setNotice('')
    if(!review)return setReview(true)
    change(()=>family?api.sendFamilyInvite(phone,target,'Family'):api.sendFriendRequest(phone,target),'Invite saved. They can respond here with that number.')
  }
  const connected=rows.filter(r=>r.status==='accepted')
  const pending=rows.filter(r=>r.status==='pending')
  return <div className="page circles">
    <Link to="/profile"><ArrowLeft size={17}/>{tr('Profile')}</Link>
    <section className="circle-hero">
      <Users size={27}/><h1>{tr(family?'Family Mode':'Friends')}</h1>
      <p>Track a shared bill or try a seven-day challenge. Your balances, savings and habits stay private.</p>
      <div><span><b>{busy||failed?'–':connected.length}</b> Connected</span><span><b>{busy||failed?'–':pending.length}</b> Pending</span></div>
    </section>
    <div className="circle-actions">
      <Link to="/splits"><Receipt size={19}/>Split a bill</Link>
      <button onClick={async()=>setNotice(await shareInvite())}><Share2 size={19}/>Share challenge</button>
    </div>
    <form className="card" onSubmit={invite}>
      <label htmlFor="circle-number">Invite by Viya phone number</label>
      <input className="form-input" type="tel" id="circle-number" placeholder="10-digit number" value={number} maxLength={18}
        onChange={e=>{setNumber(e.target.value);setReview(false);setNotice('')}}/>
      <p>{review?'Send an invitation to '+target+'? They can see your phone number.':'In-app invitation only. No SMS will be sent.'}</p>
      <button className="btn-primary" disabled={busy||failed||!number}>{review?'Send invite':'Review invite'}</button>
    </form>
    {notice&&<p role="status">{notice}</p>}
    {failed?<button onClick={refresh}>Couldn’t load connections · Retry</button>:<>
      <h2>Connections</h2>
      {!rows.length&&!busy&&<p>Invites and accepted connections appear here.</p>}
      {[...pending,...connected].map(r=>{
        const accept=r.status==='pending'&&r.incoming
        const label=r.status==='accepted'?'Remove':'Cancel invite'
        return <article className="card" key={r.id}>
          <strong>{r.name} · {accept?'Received':r.status==='pending'?'Sent':'Connected'}</strong>
          <div className="circle-actions">
            {accept?<>
              <button disabled={busy} onClick={()=>change(()=>api.respondFamilyInvite(r.id,'accepted'),'Connected')}>Accept</button>
              <button disabled={busy} onClick={()=>change(()=>api.respondFamilyInvite(r.id,'declined'),'Declined')}>Decline</button>
            </>:remove===r.id?<>
              <button disabled={busy} onClick={()=>change(()=>api.removeFamilyConnection(r.id),'Removed')}>Confirm removal</button>
              <button onClick={()=>setRemove(null)}>Keep</button>
            </>:<button disabled={busy} onClick={()=>setRemove(r.id)}>{label}</button>}
          </div>
        </article>
      })}
    </>}
    <Link to="/referral">Share a sample day →</Link>
  </div>
}
