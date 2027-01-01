import {useState} from 'react'
import {Link} from 'react-router-dom'
import {useApp} from '../lib/store'
import {api} from '../lib/supabase'
import {dayPlan} from '../lib/digest'
import {formatINR as money} from '../lib/utils'
import {tr} from '../lib/i18n'
import {Digest,DigestActions,Jump,useDigest,label,local} from '../components/Digest'

async function load(){
  const h=await api.home()
  if(!Array.isArray(h?.daily)||!h.routine?.today)throw Error()
  return [dayPlan(h),dayPlan(h,1)]
}

export default function MorningBrief(){
  const {phone}=useApp()
  const state=useDigest(phone,load)
  const [index,setIndex]=useState(0)
  const d=state.data?.[index]
  return <Digest state={state} title={tr('Daily Brief')}>
    <div className="dg-tabs">{['Today','Tomorrow'].map((k,i)=>
      <button key={k} aria-pressed={i===index} onClick={()=>setIndex(i)}>{tr(k)}</button>)}</div>
    {d&&<>
      <section className="dg-hero">
        <span>{label(d.date,true)} · {label(d.date)} · IST</span>
        <h2>{index?local('Spending limit','செலவு வரம்பு'):tr(d.left<0?'Over today’s limit':'Left today')}</h2>
        <strong>{d.left===null?local('No limit','வரம்பு இல்லை'):money(Math.abs(d.left))}</strong>
        {index===0&&<div className="dg-glass">{tr('Spent')} {money(d.spent)}{d.limit?' · '+tr('Limit')+' '+money(d.limit):''}</div>}
        <Link to={index||!d.limit?'/budget':'/expenses'}>{index||!d.limit?tr('Daily Budget'):tr('Expenses')} ↗</Link>
      </section>
      <div className="dg-pair">
        <Link to="/habits">{tr('Habits')}<strong>{index?d.total:d.done+' / '+d.total}</strong>
          <small>{index?local('Daily routine','தினசரி பழக்கங்கள்'):tr('Done Today')}</small></Link>
        <Link to="/reminders">{tr('Reminders')}<strong>{d.reminders.length}</strong>
          <small>{local('Scheduled','திட்டமிட்டவை')}</small></Link>
      </div>
      <section className="dg-panel">
        <h2>{tr('Bills')}</h2>
        {d.bills.length?d.bills.map((b,i)=><Jump key={i} to="/bills" title={b.name} value={money(b.amount)}
          sub={b.due_date<d.date?local('Overdue','தவணை கடந்தது')+' · '+label(b.due_date):tr(index?'Tomorrow':'Today')}/>):
          <Jump to="/bills" title={local('No unpaid bills due','செலுத்த வேண்டிய பில் இல்லை')}/>}
      </section>
      <section className="dg-panel">
        <h2>{local('Daily savings pace','தினசரி சேமிப்பு இலக்கு')}</h2>
        {d.target!==null&&<strong className="dg-net">{money(d.target)}</strong>}
        <small>{index?local('Assumes no further savings today.','இன்று இனி சேமிக்காவிட்டால் தேவைப்படும் தொகை.'):local('For dated goals. Your budget stays separate.','தேதி உள்ள இலக்குகளுக்கு மட்டும். பட்ஜெட் தனி.')}</small>
        {d.goals.map(g=><Jump key={g.id} title={g.name} sub={g.percent+'%'} to="/goals"
          value={g.perDay?money(g.perDay):local('Review date','தேதியைப் பார்')}/>)}
        {!d.goals.length&&<Jump title={tr('New Goal')} to="/goals"/>}
      </section>
      <section className="dg-panel"><h2>{tr('Reminders')}</h2>
        {d.reminders.map((r,i)=><Jump key={i} to="/reminders" title={r.title} value={String(r.time).slice(0,5)}/>)}
        {!d.reminders.length&&<Jump title={tr('Daily reminder')} to="/reminders"/>}
      </section>
      <DigestActions daily/>
    </>}
  </Digest>
}
