import {tr} from '../lib/i18n'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Share2, Trophy } from 'lucide-react'
import { api } from '../lib/supabase'
import { homeSummary, challenges, shareInvite } from '../lib/rhythm'
import { formatINR } from '../lib/utils'
import '../components/Rhythm.css'

export default function Challenges(){
  const [snapshot,setSnapshot]=useState()
  const [message,setMessage]=useState('')
  useEffect(()=>{
    let live=true
    api.home().then(data=>{if(live)setSnapshot(data)}).catch(()=>{if(live)setSnapshot(null)})
    return ()=>{live=false}
  },[])
  const {week}=homeSummary(snapshot)
  const budget=snapshot?.daily_budget || null
  const items=challenges(week,snapshot?.routine.noSpend,budget)
  return <div className="page page-padded quests">
    <Link to="/"><ArrowLeft size={16}/> {tr("Home")}</Link>
    <h1>Seven days together</h1>
    <p>Each day with a purchase or a confirmed ₹0 check-in counts once. The window moves forward at midnight in India.</p>
    {!snapshot ? <p role="status">{snapshot===null?'Could not load your week. Refresh to try again.':'Loading your week…'}</p> :
      <div className="quest-grid">
      {items.map(({name,count,target,detail})=><section className="quest" key={name}>
        <Trophy size={21}/><h2>{name}</h2>
        <strong>{Math.min(count,target)} / {target}</strong>
        <progress aria-label={name} value={Math.min(count,target)} max={target}/>
        <p>{detail}</p>
        <small>{count>=target?'✓ Complete':(target-count)+' more '+(target-count===1?'day':'days')}</small>
      </section>)}
      <section className="quest">
        <h2>Today’s limit</h2><strong>{budget?formatINR(budget):'Set a limit'}</strong><p>Changing the limit recalculates your in-range days.</p>
        <Link to="/budget">Edit limit →</Link>
      </section>
    </div>}
    <div className="card">
      <Link to="/">Check in on Home →</Link>
      <h2>Want company?</h2>
      <p>Invite a friend to check in for seven days. Only the invitation and a public link are shared.</p>
      <button className="btn-primary" onClick={async()=>setMessage(await shareInvite())}><Share2 size={16}/> {tr("Invite a friend")}</button>
      <p role="status" style={{overflowWrap:'anywhere'}}>{message}</p>
      <Link to="/premium">See your weekly review →</Link>
    </div>
  </div>
}
