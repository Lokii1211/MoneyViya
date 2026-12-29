import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Check } from 'lucide-react'
import { api } from '../lib/supabase'

const choices = [
  ['plus_149','I’d consider ₹149 / month'],
  ['lower_price','Only at a lower price'],
  ['free','Free works for me'],
]
export default function PremiumUpgrade() {
  const [state, setState] = useState(() => sessionStorage.getItem('viya-plan-vote') || '')
  async function vote(choice) {
    if (state === 'saving' || state === 'done') return
    setState('saving')
    try {
      await api.vote(choice)
      sessionStorage.setItem('viya-plan-vote','done')
      setState('done')
    } catch { setState('error') }
  }
  return <main className="page page-padded" style={{maxWidth:600,margin:'auto'}}>
    <Link to="/settings" style={{color:'var(--text)',display:'inline-flex',gap:8}}><ArrowLeft size={20}/> Settings</Link>
    <h1 style={{marginBlock:20}}>Your plan</h1>
    <section className="card">
      <h2>Free · ₹0</h2>
      <p style={{marginBlock:12}}>Track expenses, set goals and download this month’s entries. No payment details needed.</p>
      <Link className="btn-primary" to="/expenses">Open Money</Link>
    </section>
    <section className="card" style={{marginTop:18}}>
      <strong style={{color:'var(--primary)'}}>Proposed plan</strong>
      <h2 style={{marginBlock:10}}>Viya Plus</h2>
      <p>Would you pay for automatic recurring expense detection, custom monthly reports and a weekly spending review?</p>
      <p style={{marginBlock:12,fontSize:14}}>This is a pricing survey. Your choice is logged without your phone number. No subscription or charge.</p>
      <div aria-live="polite">
        {state === 'done' ? <p><Check size={18}/> Thanks for helping shape Viya.</p> :
        choices.map(([choice, label]) => <button key={choice} disabled={state === 'saving'}
          className="btn-secondary" style={{width:'100%',marginBottom:8}} onClick={() => vote(choice)}>{label}</button>)}
        {state === 'error' && <p role="alert">Couldn’t save your vote. Please try again.</p>}
      </div>
    </section>
  </main>
}
