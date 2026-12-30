import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Coffee, Utensils, Bus, RotateCcw, Check, Wallet, Goal, Bell } from 'lucide-react'
import { formatINR } from '../lib/utils'
import './Welcome.css'

const samples = [
  { label: 'Lunch', amount: 180, icon: Utensils, note: 'Lunch-ku ₹180 spend pannen' },
  { label: 'Bus', amount: 35, icon: Bus, note: 'Bus ticket ₹35' },
  { label: 'Tea', amount: 20, icon: Coffee, note: 'Spent ₹20 on tea' },
]
const features = [
  [Wallet, 'Catch the small spends', 'Log purchases in chat or add them by hand. See today’s spending and your monthly total together.'],
  [Goal, 'Save for something real', 'Give your next trip or emergency fund a target. Add to it as you save.'],
  [Bell, 'Remember the due date', 'Keep rent, phone bills and recurring payments in one list. Set reminders before they slip your mind.'],
]

export default function Landing() {
  const [ids, setIds] = useState([0])
  const [sample, setSample] = useState(1)
  const spent = ids.reduce((total, i) => total + samples[i].amount, 0)
  const done = ids.length === samples.length
  const record = () => {
    if (done) { setIds([]); setSample(0); return }
    const next = [...ids, sample]
    setIds(next)
    setSample(samples.findIndex((_, i) => !next.includes(i)))
  }
  return <div className="welcome">
    <header><Link className="viya-brand" to="/"><img src="/logo-192.png" alt=""/>Viya</Link>
      <nav><a href="#how">How it works</a><a href="#questions">FAQ</a><Link className="viya-login" to="/auth">Sign in <ArrowUpRight size={16}/></Link></nav>
    </header>
    <main id="main-content">
      <section className="viya-first">
        <div className="viya-pitch">
          <span className="viya-eyebrow">Personal finance for India</span>
          <h1>Where did my<br/><em>money go?</em></h1>
          <p>Tell Viya what you spent in English, Hindi or Tanglish. See what’s left in your daily budget and how much you’ve spent this month.</p>
          <Link className="viya-start" to="/auth?mode=register">Start tracking free <ArrowRight size={20}/></Link>
          <small>No bank connection or card needed.</small>
          <p style={{marginTop:16,fontSize:15}}><a style={{textDecoration:"underline",fontWeight:600}} href="/daily-budget-calculator.html">Free daily budget calculator →</a></p>
        </div>
        <div className="viya-try" id="demo">
          <div className="viya-sheet">
            <div className="viya-demo-head"><strong>Try a sample day</strong><span>Demo only</span></div>
            <div className="viya-balance">
              <span>Left today</span>
              <strong aria-live="polite">{formatINR(500 - spent)}</strong>
              <div className="viya-rail"><i style={{width: spent / 5 + '%'}}/></div>
              <div className="viya-meta"><span>{formatINR(spent)} spent</span><span>₹500 budget</span></div>
            </div>
            <div className="viya-purchases">
              {ids.length === 0 && <p>Start with a sample purchase below.</p>}
              {ids.map(i => {
                const { label, amount, icon:Icon } = samples[i]
                return <div key={i}><span><Icon size={17}/></span>{label}<b>−{formatINR(amount)}</b></div>
              })}
            </div>
            {!done && <div className="viya-choices">{samples.map(({label}, i) =>
              <button key={i} disabled={ids.includes(i)} aria-pressed={sample===i} onClick={() => setSample(i)}>{ids.includes(i) && <Check size={13}/>}{label}</button>)}</div>}
            <button className="viya-add-sample" onClick={record}>
              {done ? <>Reset demo <RotateCcw size={17}/></> : <>Add “{samples[sample].note}” <ArrowRight size={18}/></>}
            </button>
          </div>
        </div>
      </section>
      <section id="how">
        <h2>From the first chai to the last bill</h2>
        <div>{features.map(([Icon,title,copy]) => <article key={title}><Icon size={23}/><h3>{title}</h3><p>{copy}</p></article>)}</div>
      </section>
      <section style={{padding:'28px 22px',borderRadius:24,background:'#d8f1df',marginBottom:40}}>
        <h2>Want to try Viya on Android?</h2>
        <p style={{margin:'10px 0'}}>Track a purchase or mark a no-spend day. Get an invitation when testing opens.</p>
        <Link style={{fontWeight:700,textDecoration:'underline'}} to="/android-beta">Join the tester list →</Link>
      </section>
      <section id="questions">
        <h2>Before you start</h2>
        <div>
          <details><summary>Do I need to connect my bank?</summary><p>No. You can enter a purchase yourself or describe it in chat. The sample above stays on this page.</p></details>
          <details><summary>Can I use Tanglish?</summary><p>Yes. Try “Lunch-ku ₹180 spend pannen”. Review the amount and category in Money after Viya logs it.</p></details>
          <details><summary>What does Viya cost?</summary><p>Expense tracking, savings goals and monthly CSV export are free. Paid plans are still being evaluated.</p></details>
          <details><summary>Can I download my expenses?</summary><p>Open Money, pick a month and choose Export CSV to download its entries. Keep the file somewhere private.</p></details>
        </div>
      </section>
    </main>
    <footer><strong>Viya</strong><Link to="/help">Help</Link><Link to="/privacy">Privacy</Link><Link to="/account-deletion">Delete account</Link><Link to="/terms">Terms</Link></footer>
  </div>
}
