import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Check } from 'lucide-react'
import { useApp } from '../lib/store'
import { api } from '../lib/supabase'
import { ledgerDate, ledgerMonth, ledgerLabel } from '../lib/account'
import { reviewWeeks } from '../lib/insights'
import { formatINR } from '../lib/utils'

const choices = [
  ['plus_149','I’d consider ₹149 / month'],
  ['lower_price','Only at a lower price'],
  ['free','Free works for me'],
]

function Review({result}) {
  if(!result) return <p role="status">{result===null?'Couldn’t load your expenses. Try refreshing.':'Checking your entries…'}</p>
  const {current,prior,difference,repeats,changes} = result
  return <>
    {[current,prior].map(w=><div key={w.days[0].date} style={{display:'flex',justifyContent:'space-between',gap:10,marginBlock:16}}>
      <div>{ledgerLabel(w.days[0].date)} – {ledgerLabel(w.days[6].date)}
        <div className="body-s text-secondary">{w.active} {w.active===1?'day':'days'} with purchases</div>
      </div>
      <strong>{w.active ? formatINR(w.spent) : 'No entries'}</strong>
    </div>)}
    <p>{difference===null ? 'Log expenses in both weeks to compare.' : difference===0 ? 'Both weeks have the same recorded total.' :
      formatINR(Math.abs(difference))+(difference>0?' more':' less')+' recorded in the latest week.'}</p>
    <p className="body-s text-secondary" style={{marginTop:6}}>Includes today so far, in India time. Missing entries can change the comparison.</p>
    {difference!==null && changes.length>0 && <section aria-label="Changes by category">
      <h3 style={{marginBlock:14}}>What changed?</h3>
      <p className="body-s text-secondary">Top changes from the previous seven days. Each amount reflects logged purchases only.</p>
      {changes.slice(0,4).map(c=><div key={c.category} style={{display:'flex',gap:10,alignItems:'center',justifyContent:'space-between',paddingBlock:12,borderBottom:'1px solid var(--border)'}}>
        <div style={{minWidth:0,overflowWrap:'anywhere'}}><strong style={{textTransform:'capitalize'}}>{c.category}</strong>
          <div className="body-s text-secondary">{formatINR(c.previous)} → {formatINR(c.latest)}</div></div>
        <strong style={{fontVariantNumeric:'tabular-nums'}}>{c.change===0?'Same':formatINR(c.change,true)}</strong>
      </div>)}
    </section>}
    <h3 style={{marginBlock:14}}>Possible repeats</h3>
    {repeats.length ? <>{repeats.slice(0,3).map(r=><p key={r.category+':'+r.amount} style={{overflowWrap:'anywhere'}}>
      {formatINR(r.amount)} · {r.category} · {r.days} different days</p>)}
      <p className="body-s text-secondary">Matches use amount and category. Check your entries to see which purchases are related.</p></> :
      <p className="body-s text-secondary">When the same amount and category appear on three different days within 14 days, you’ll see them here.</p>}
    <Link className="btn-secondary" style={{marginTop:16}} to="/expenses">Review purchases</Link>
  </>
}

export default function PremiumUpgrade() {
  const {phone} = useApp()
  const [voteValue,setVote] = useState()
  const [status,setStatus] = useState('')
  const [review,setReview] = useState()
  useEffect(()=>{
    let active=true
    const now=new Date()
    api.routine().then(r=>{if(active)setVote(r.choice)}).catch(()=>{if(active)setStatus('loadError')})
    Promise.all([api.monthTransactions(phone,now),Number(ledgerDate(now).slice(-2))<14 ?
      api.monthTransactions(phone,ledgerMonth(-1,now)) : []])
      .then(([a,b])=>{if(active)setReview(reviewWeeks([...a,...b],now))})
      .catch(()=>{if(active)setReview(null)})
    return ()=>{active=false}
  },[phone])
  async function vote(choice) {
    if (status==='saving' || choice===voteValue) return
    setStatus('saving')
    try {
      const result=await api.vote(choice)
      setVote(result.state.choice)
      setStatus('done')
    } catch {setStatus('error')}
  }
  return <main className="page page-padded" style={{maxWidth:600,margin:'auto',paddingBottom:120}}>
    <Link to="/" style={{color:'var(--text)',display:'inline-flex',gap:8}}><ArrowLeft size={20}/> Home</Link>
    <h1 style={{marginBlock:20}}>Weekly review</h1>
    <section className="card">
      <strong style={{color:'var(--primary)'}}>Viya Plus · Free preview</strong>
      <Review result={review}/>
    </section>
    <section className="card" style={{marginTop:18}}>
      <h2>Your plan · Free</h2>
      <p style={{marginBlock:12}}>Manual tracking, goals and monthly CSV downloads are free.</p>
      <h3>Would you pay for Plus?</h3>
      <p style={{marginBlock:10}}>We’re considering weekly reviews, repeat alerts and custom reports.</p>
      <p className="body-s text-secondary" style={{marginBottom:16}}>Optional survey only. Your latest choice is saved with your account. You can change it here. No subscription or charge.</p>
      <div aria-live="polite">
        {choices.map(([choice, label]) => <button key={choice} disabled={status==='saving'||voteValue===undefined}
          aria-pressed={choice===voteValue} className={choice===voteValue?'btn-primary':'btn-secondary'}
          style={{width:'100%',marginBottom:8}} onClick={() => vote(choice)}>{choice===voteValue && <Check size={16}/>}{label}</button>)}
        {status==='done' && <p>Saved. Thanks for helping shape Viya.</p>}
        {status==='error' && <p role="alert">Couldn’t save your vote. Please try again.</p>}
        {status==='loadError' && <p role="alert">Couldn’t load your choice. Please refresh.</p>}
      </div>
    </section>
  </main>
}
