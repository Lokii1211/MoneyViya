import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowUpRight } from 'lucide-react'
import { useApp } from '../lib/store'
import { api } from '../lib/supabase'
import { ledgerDate } from '../lib/account'
import { loadMonths } from '../lib/monthReview'
import { formatINR as money } from '../lib/utils'

function Summary({ data:d, forecast }) {
  const estimate = d.projected !== null
  const difference = d.change === null ? 'No expenses logged for the earlier period.' :
    d.change === 0 ? 'Same recorded spending in both periods.' :
    money(Math.abs(d.change)) + (d.change > 0 ? ' more' : ' less') + ' than last month over the same days.'
  return <>
    <section className="month-focus">
      <span>{forecast && estimate ? 'Estimated month-end spend' : 'Spent this month'}</span>
      <strong>{money(forecast && estimate ? d.projected : d.spent)}</strong>
      {forecast ? <p>{estimate ?
        money(d.spent) + ' logged over ' + d.elapsed + ' calendar days × ' + d.days + ' days ÷ ' + d.elapsed + '. One-off purchases can skew this estimate.' :
        d.elapsed === d.days ? 'Last day of the month. Only recorded spending is shown.' :
        'An estimate needs expenses on at least three separate days. You have ' + d.tracked + '.'}</p> :
        <p>Through {d.today} · India time</p>}
    </section>
    <div className="month-pair">
      <article><span>Income logged</span><b>{d.income ? money(d.income) : 'None yet'}</b></article>
      <article><span>Income minus spending</span><b>{d.income ? money(d.net) : '—'}</b></article>
    </div>
    <article>
      <h2>Days 1–{d.paired} of each month</h2>
      <p>{d.current} · {money(d.pairedSpend)}<br/>{d.previous} · {money(d.prior)}</p>
      <p>{difference}</p>
    </article>
    {forecast && <article>
      <h2>Unpaid bills due this month · {money(d.dueTotal)}</h2>
      <p>From today onwards. Shown separately to avoid counting a bill twice.</p>
      {d.due.slice(0,6).map(b => <p key={b.id}>{b.due_date} · {b.name} · {money(b.amount)}</p>)}
      <Link to="/bills">All bills ({d.due.length} due this month)</Link>
    </article>}
    <article className="spending-groups">
      <h2>Where your money went</h2>
      {!d.spent && <p>No expenses logged this month.</p>}
      {d.categories.map(c => <details key={c.name}>
        <summary>{c.name} · {money(c.amount)}<meter aria-label={c.name+' share of spending'} min={0} max={1} value={c.share}/></summary>
        <p>Days 1–{d.paired} · {money(c.compared)} this month, {money(c.prior)} last month.</p>
        {forecast && c.projected !== null && <p>Estimated month end · {money(c.projected)}</p>}
      </details>)}
    </article>
    <nav aria-label="Review money">
      <Link to={forecast ? '/insights' : '/predictions'}>{forecast ? 'Insights' : 'Forecast'} <ArrowUpRight size={16}/></Link>
      <Link to="/budget">Budget</Link><Link to="/expenses">Entries</Link>
    </nav>
  </>
}

export default function MonthView({ forecast = false }) {
  const { phone } = useApp()
  const nav = useNavigate()
  const [attempt, retry] = useState(0)
  const [result, setResult] = useState(null)
  const [day, setDay] = useState(() => ledgerDate(new Date()))
  useEffect(() => {
    const refresh = () => setDay(ledgerDate(new Date()))
    const timer = setInterval(refresh, 60000)
    window.addEventListener('focus', refresh)
    return () => { clearInterval(timer); window.removeEventListener('focus', refresh) }
  }, [])
  const key = [phone, day, attempt, forecast].join('/')
  useEffect(() => {
    let active = true
    if (phone) loadMonths(api, phone, new Date(), forecast)
      .then(data => { if (active) setResult({key,data}) })
      .catch(() => { if (active) setResult({key,failed:true}) })
    return () => { active = false }
  }, [phone, key, forecast])
  return <div className="page month-review">
    <header><button className="back-btn" aria-label="Back" onClick={() => nav(-1)}><ArrowLeft size={20}/></button>
      <h1>{forecast ? 'Forecast' : 'Insights'}</h1></header>
    {result?.key !== key ? <p role="status">Loading your ledger…</p> :
      result.failed ? <article role="alert">Couldn’t load your ledger. <button onClick={() => retry(v => v+1)}>Retry</button></article> :
      <Summary data={result.data} forecast={forecast}/>}
  </div>
}
