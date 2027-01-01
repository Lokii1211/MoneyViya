import {useState} from 'react'
import {Link} from 'react-router-dom'
import {api} from '../lib/supabase'
import {useApp} from '../lib/store'
import {dateRange,weekComparison,mondayOf,shift} from '../lib/digest'
import {formatINR as money} from '../lib/utils'
import {tr} from '../lib/i18n'
import {Digest,DigestActions,Jump,useDigest,label,local} from '../components/Digest'

async function load(phone,today){
  const rows=await dateRange(api,phone,shift(mondayOf(today),-7),today)
  return weekComparison(rows,today)
}

function Summary({current,previous,bars,change}){
  const [selected,setSelected]=useState(current.end)
  const focus=bars.find(b=>b.date===selected)||bars.find(b=>b.date===current.end)
  const scale=Math.max(1,...bars.flatMap(b=>[b.amount,b.previous]))
  const span=r=>label(r.start)+' – '+label(r.end)
  return <>
    <section className="dg-hero">
      <span>{span(current)} · IST</span>
      <h2>{tr('Spent')}</h2>
      <strong>{money(current.spent)}</strong>
      <div className="dg-glass">{span(previous)} · {money(previous.spent)}
        {change!==null?' · '+(change>0?'+':'')+change+'%':''}</div>
      <small>{local('Same weekdays last week, based on logged entries.','கடந்த வாரத்தின் அதே நாட்களின் பதிவுகளுடன் ஒப்பீடு.')}</small>
    </section>
    <div className="dg-pair">
      <div>{tr('Income')}<strong>{money(current.income)}</strong></div>
      <div>{local('Income − spending','வரவு − செலவு')}<strong>{money(current.net)}</strong></div>
    </div>
    <section className="dg-panel">
      <h2>{local('Spending by day','நாள் வாரியான செலவு')}</h2>
      <div className="dg-chart">{bars.map(b=>
        <button key={b.date} disabled={b.amount===null} aria-pressed={b.date===focus.date}
          aria-label={label(b.date)+(b.amount===null?'':' · '+money(b.amount))} onClick={()=>setSelected(b.date)}>
          <span>{b.amount!==null&&<>
            <i style={{height:b.amount/scale*100+'%'}}/><i style={{height:b.previous/scale*100+'%'}}/>
          </>}</span>
          {label(b.date,true)}
        </button>)}</div>
      <div className="dg-legend" aria-live="polite">
        <span>{label(focus.date)} · {money(focus.amount)}</span>
        <span>{label(shift(focus.date,-7))} · {money(focus.previous)}</span>
      </div>
      <small>{local('Tap a day to compare. A blank day may have missing entries.','ஒப்பிட நாளைத் தொடவும். காலியான நாட்களில் பதிவுகள் விடுபட்டிருக்கலாம்.')}</small>
    </section>
    <section className="dg-panel">
      <h2>{local('Where it went','செலவு வகைகள்')}</h2>
      {current.categories.length?current.categories.map(c=>
        <Jump key={c.name} to="/expenses" title={tr(c.name)} sub={Math.round(c.amount/current.spent*100)+'%'} value={money(c.amount)}/>):
        <Jump to="/expenses" title={local('No expenses logged this week','இந்த வாரம் செலவு பதிவுகள் இல்லை')}/>}
    </section>
    <Link to="/report" className="btn-secondary">{local('Monthly report','மாத அறிக்கை')} →</Link>
    <DigestActions/>
  </>
}

export default function WeeklyReport(){
  const {phone}=useApp()
  const state=useDigest(phone,load)
  return <Digest title={tr('Weekly Report')} state={state}>
    {state.data&&<Summary key={state.data.current.end} {...state.data}/>}
  </Digest>
}
