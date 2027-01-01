import {useEffect,useRef,useState} from 'react'
import {Link} from 'react-router-dom'
import {useApp} from '../lib/store'
import {api} from '../lib/supabase'
import {formatINR as money} from '../lib/utils'
import {validAmount} from '../lib/account'
import {dateRange,shift} from '../lib/digest'
import {calendarDay,nextDue,renewalSummary,similarPlan,suggestions} from '../lib/renewals'
import {Digest,local as t,useDigest} from '../components/Digest'
import './Renewals.css'

async function load(phone,today){
  const bills=await api.billLedger(phone)
  return {...renewalSummary(bills,today),today}
}
const blank={name:'',amount:'',frequency:'monthly',due_date:''}
const cycle=k=>({monthly:t('Monthly','மாதந்தோறும்'),weekly:t('Weekly','வாரந்தோறும்'),yearly:t('Yearly','ஆண்டுதோறும்')})[k]

export default function Subscriptions(){
  const {phone}=useApp()
  const state=useDigest(phone,load)
  const s=state.data
  return <Digest title={t('Renewals','சந்தாக்கள்')} state={state}>
    {s&&<Review key={phone+s.today} s={s} phone={phone} refresh={state.refresh}/>}
  </Digest>
}

function Review({s,phone,refresh}){
  const [form,edit]=useState(null)
  const [found,setFound]=useState(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const lock=useRef(false)
  const panel=useRef(null)
  useEffect(()=>{if(form)panel.current?.scrollIntoView({block:'nearest'})},[!!form])
  function review(row){setError('');edit(row)}
  async function run(task){
    if(lock.current)return
    lock.current=true
    setBusy(true)
    setError('')
    try{await task()}
    catch{setError(t('Could not confirm this change. Refresh to check your plans.','மாற்றத்தை உறுதிப்படுத்த முடியவில்லை. புதுப்பித்துச் சரிபார்க்கவும்.'))}
    finally{lock.current=false;setBusy(false)}
  }
  function scan(){
    run(async()=>{
      try{
        const rows=await dateRange(api,phone,shift(s.today,-119),s.today)
        setFound(suggestions(rows,s.active,s.today))
      }catch{setError(t('History unavailable. Try checking again.','பதிவுகளைப் பெற முடியவில்லை. மீண்டும் முயலவும்.'))}
    })
  }
  function save(e){
    e.preventDefault()
    const name=form.name.trim()
    if(!name||!validAmount(form.amount)||!calendarDay(form.due_date)){
      setError(t('Check the name, price and date.','பெயர், தொகை, தேதியைச் சரிபார்க்கவும்.'));return
    }
    const plan={name,amount:Number(form.amount),due_date:form.due_date,frequency:form.frequency,
      bill_type:'subscription',status:'pending',auto_debit:false,notes:form.notes||'viya-day:'+Number(form.due_date.slice(-2))}
    run(async()=>{
      if(similarPlan(await api.billLedger(phone),plan)){
        setError(t('Already tracking this name, price and schedule.','இந்தச் சந்தா ஏற்கனவே உள்ளது.'));return
      }
      if(!await api.addBill(phone,plan))throw Error()
      refresh()
    })
  }
  function advance(b,due){
    if(!window.confirm(t('Mark this cycle paid and move the due date to ','இந்தத் தவணையைச் செலுத்தியதாகப் பதிவு செய்து அடுத்த தேதியை மாற்றவா ') +due+'? '+t('No payment or expense will be created.','பணம் செலுத்தப்படாது. செலவு பதிவு செய்யப்படாது.')))return
    run(async()=>{
      if(!await api.advanceBill(b,due))throw Error()
      refresh()
    })
  }
  function stop(b){
    if(!window.confirm(t('Remove this bill from Viya only? Cancel with the provider separately.','வியாவில் இந்தக் கட்டணப் பதிவை நீக்கவா? சேவையைத் தனியாக ரத்து செய்ய வேண்டும்.')))return
    run(async()=>{
      if(!await api.deleteBill(b.id,b.due_date))throw Error()
      refresh()
    })
  }
  return <>
    <section className="dg-hero">
      <span>{t('Next 7 days including today','இன்று உட்பட அடுத்த 7 நாட்கள்')} · IST</span>
      <strong>{money(s.soon)}</strong>
      <div className="dg-glass">{s.active.length} {t('tracked','சந்தாக்கள்')} · {t('Overdue','தாமதம்')} {money(s.late)}</div>
    </section>
    <div className="dg-pair">
      <div>{t('Monthly average','மாத சராசரி')}<strong>{money(s.month)}</strong></div>
      <div>{t('Annual estimate','வருட மதிப்பீடு')}<strong>{money(s.year)}</strong></div>
    </div>
    <small>{t('Estimates use 52 weekly or 12 monthly payments. Viya only tracks dates. It never charges you.','ஆண்டுக்கு 52 வாரங்கள் அல்லது 12 மாதங்களின் மதிப்பீடு. வியா பணம் வசூலிக்காது.')}</small>
    <div className="dg-actions rn-actions">
      <button disabled={busy||!!form} onClick={()=>review(blank)}>{t('Add renewal','சந்தா சேர்')} ＋</button>
      <button disabled={busy||!!form} onClick={scan}>{t('Find repeats','மீண்டும் வந்த செலவுகள்')}</button>
    </div>
    {busy&&<small role="status">{t('Checking…','சரிபார்க்கிறது…')}</small>}
    {error&&<div role="alert" className="rn-error">{error}</div>}
    {form?<form className="dg-panel rn-form" ref={panel} onSubmit={save}>
      <h2>{t('Review renewal','சந்தாவைச் சரிபார்க்கவும்')}</h2>
      <label>{t('Plan name','சந்தா பெயர்')}<input className="form-input" required maxLength={60} value={form.name} onChange={e=>edit({...form,name:e.target.value})}/></label>
      <label>{t('Price per payment','தவணைத் தொகை')} (₹)<input className="form-input" required inputMode="decimal" value={form.amount} onChange={e=>edit({...form,amount:e.target.value})}/></label>
      <label>{t('Frequency','இடைவெளி')}<select className="form-input" value={form.frequency} onChange={e=>edit({...form,frequency:e.target.value,notes:null})}>
        {['weekly','monthly','yearly'].map(k=><option key={k} value={k}>{cycle(k)}</option>)}
      </select></label>
      <label>{t('Next due date','அடுத்த தேதி')}<input className="form-input" required type="date" value={form.due_date} onChange={e=>edit({...form,due_date:e.target.value,notes:null})}/></label>
      <div className="dg-actions rn-actions">
        <button disabled={busy} type="submit">{t('Track renewal','சேமி')}</button>
        <button type="button" disabled={busy} onClick={()=>review(null)}>{t('Cancel','ரத்து')}</button>
      </div>
    </form>:found&&<section className="dg-panel">
      <h2>{t('Possible renewals','சாத்தியமான சந்தாக்கள்')}</h2>
      <small>{t('Last 120 days of logged expenses. Suggestions stay out of totals until you confirm.','கடந்த 120 நாள் பதிவுகள். உறுதி செய்தால் மட்டுமே மொத்தத்தில் சேரும்.')}</small>
      {!found.length&&<p>{t('No new matches. Look for three equal payments with the same name.','ஒரே பெயர், ஒரே தொகையுடன் மூன்று பதிவுகள் தேவை.')}</p>}
      {found.map(r=><div className="rn-item" key={r.name+r.amount}>
        <b>{r.name} · {money(r.amount)}</b><small>{cycle(r.frequency)} · {r.dates.join(' · ')}</small>
        <button disabled={busy} onClick={()=>review(r)}>{t('Review','சரிபார்')}</button>
      </div>)}
    </section>}
    <section className="dg-panel">
      <h2>{t('Tracked renewals','பதிவு செய்த சந்தாக்கள்')}</h2>
      {!s.active.length&&<p>{t('Add your first plan or look for repeat payments.','முதல் சந்தாவைச் சேர்க்கவும்.')}</p>}
      {s.active.map(b=>{
        const due=nextDue(b)
        return <div key={b.id} className="rn-item">
          <div className="dg-row"><span>{b.name}<small>{cycle(b.frequency)} · {b.due_date||t('No date','தேதி இல்லை')}</small></span>
            <strong>{money(b.amount)}</strong></div>
          {b.due_date&&b.due_date<s.today&&<small>{t('Overdue','தாமதம்')}</small>}
          <div className="dg-actions">
            {due&&<button disabled={busy} onClick={()=>advance(b,due)}>{t('Mark cycle paid','செலுத்திவிட்டேன்')}</button>}
            <button disabled={busy} onClick={()=>stop(b)}>{t('Stop tracking','கண்காணிப்பை நிறுத்து')}</button>
          </div>
        </div>
      })}
      <Link className="dg-row" to="/bills">{t('All bills','அனைத்து பில்கள்')} →</Link>
    </section>
  </>
}
