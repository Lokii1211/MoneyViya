import { useState, useEffect, useRef } from 'react'
import { BudgetRing } from '../components/TodayPanel'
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
  [Goal, 'Save for something real', 'Pick a target and a deadline. Viya calculates how much to put aside per day.'],
  [Bell, 'Remember the due date', 'Keep rent, phone bills and recurring payments in one list. Set reminders before they slip your mind.'],
]

function GoalPreview() {
  const [days,setDays]=useState(30)
  return <div className="goal-preview">
    <label htmlFor="goal-days">Save ₹3,000 in {days} days</label>
    <output htmlFor="goal-days" aria-live="polite"><b key={days}>{formatINR(3000/days)}</b> a day</output>
    <input id="goal-days" type="range" min="0" max="4" step="1" value={[10,15,20,30,60].indexOf(days)}
      aria-valuetext={days+' days'} onChange={e=>setDays([10,15,20,30,60][Number(e.target.value)])}/>
  </div>
}

function FeatureSample({index,spent}) {
  if (index===1) return <GoalPreview/>
  if (index===0) return <div className="mini-receipt">
    <span>Sample day</span><strong key={spent}>{formatINR(spent)} spent</strong>
    <a href="#demo">Edit sample ↗</a>
  </div>
  return <div className="sample-reminder"><Bell size={18}/> <span>Example · Phone bill</span><strong>Tomorrow</strong></div>
}

export default function Landing() {
  const via=new URLSearchParams(location.search).get('utm_source')
  const signup='/auth?mode=register&utm_source='+(['tamil_demo','student_demo','github'].includes(via)?via:'home')
  const root=useRef(null)
  useEffect(()=>{
    if(!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches)return
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries) if(entry.isIntersecting){
        entry.target.classList.add('arrived')
        observer.unobserve(entry.target)
      }
    },{threshold:.08})
    root.current.querySelectorAll('article,#questions,.try-android').forEach(el=>observer.observe(el))
    return ()=>observer.disconnect()
  },[])
  function tilt(event){
    if(event.pointerType!=='mouse'||!window.matchMedia('(min-width: 801px) and (prefers-reduced-motion: no-preference)').matches)return
    const node=event.currentTarget
    if(node.motionFrame) cancelAnimationFrame(node.motionFrame)
    const {clientX,clientY}=event
    node.motionFrame=requestAnimationFrame(()=>{
    const box=node.getBoundingClientRect()
    node.style.setProperty('--yaw',((clientX-box.left)/box.width-.5)*9+'deg')
    node.style.setProperty('--pitch',(.5-(clientY-box.top)/box.height)*7+'deg')
    })
  }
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
  return <div ref={root} className="welcome">
    <header><Link className="viya-brand" to="/"><img src="/logo-192.png?v=510" alt=""/>Viya</Link>
      <nav><a href="/seven-day-challenge.html">7-day challenge</a><a href="#how">How it works</a><a href="#questions">FAQ</a><Link className="viya-login" to="/auth">Sign in <ArrowUpRight size={16}/></Link></nav>
    </header>
    <main id="main-content">
      <section className="viya-first">
        <div className="viya-pitch">
          <span className="viya-eyebrow">Personal finance for India</span>
          <h1><span><b>Where</b> <b>did</b> <b>my</b></span><em>money go?</em></h1>
          <p>From ₹20 tea to a ₹1,200 bill, log expenses in English, Hindi or Tanglish. See what’s left for today.</p>
          <Link className="viya-start" to={signup}>Start tracking free <ArrowRight size={20}/></Link>
          <small>No bank connection or card needed.</small>
          <p style={{marginTop:16,fontSize:15}}><a style={{textDecoration:"underline",fontWeight:600}} href="/daily-budget-calculator.html">Free daily budget calculator →</a></p>
        </div>
        <div className="viya-try" id="demo" onPointerMove={tilt} onPointerLeave={e=>{cancelAnimationFrame(e.currentTarget.motionFrame);e.currentTarget.style.removeProperty('--yaw');e.currentTarget.style.removeProperty('--pitch')}}>
          <div className="orbit" aria-hidden="true"></div>
          <div className="viya-depth" aria-hidden="true"></div>
          <div className="coin coin-one" aria-hidden="true"><b>₹</b></div>
          <div className="coin coin-two" aria-hidden="true"><b>₹</b></div>
          <div className="viya-sheet">
            <div className="viya-demo-head"><strong>Try a sample day</strong><span>Demo only</span></div>
            <div className="viya-balance">
              <BudgetRing spent={spent} budget={500}/><span>Left today</span>
              <strong aria-live="polite"><span key={spent}>{formatINR(500 - spent)}</span></strong>
              <div className="viya-rail"><i style={{width: spent / 5 + '%'}}/></div>
              <div className="viya-meta"><span>{formatINR(spent)} spent</span><span>₹500 budget</span></div>
            </div>
            <div className="viya-purchases" aria-label="Sample purchases">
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
        <div className="viya-bento">
          <article className="week-poster">
            <span>07 / DAILY CHECK-IN</span>
            <h3>Did you spend nothing, or forget to log it?</h3>
            <p>Keep a ₹0 day separate from a blank day. Check in together while keeping each ledger private.</p>
            <div className="week-rack" aria-label="Example of a seven day tracker">{['✓','₹0','✓','·','✓','₹0','·'].map((v,i)=><b key={i} className={v==='·'?'blank':''}>{v}</b>)}</div>
            <a href="/seven-day-challenge.html">Try the seven-day challenge ↗</a>
          </article>
          {features.map(([Icon,title,copy],i) => <article key={title}><Icon size={23}/><h3>{title}</h3><p>{copy}</p><FeatureSample index={i} spent={spent}/></article>)}</div>
      </section>
      <section className="try-android" style={{padding:'28px 22px',borderRadius:24,background:'#d8f1df',marginBottom:40}}>
        <h2>Want to try Viya on Android?</h2>
        <p style={{margin:'10px 0'}}>Track a purchase or mark a no-spend day. Get an invitation when testing opens.</p>
        <Link style={{fontWeight:700,textDecoration:'underline'}} to="/android-beta">Join the tester list →</Link>
      </section>
      <section id="questions">
        <h2>Before you start</h2>
        <div>
          <details><summary>How do I track a no-spend day?</summary><p>Tap No spend today on Home. You can undo it or log a purchase later. Only confirmed days count toward your challenge.</p></details>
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
