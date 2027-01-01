import {tr} from '../lib/i18n'
import {useRef,useState} from 'react'
import {Link} from 'react-router-dom'
import {combinedPlan} from '../lib/goalBasket'
import {ledgerDate} from '../lib/account'
import {rupees} from '../lib/coach'
import {api} from '../lib/supabase'
import {formatINR as money} from '../lib/utils'

export default function GoalBasket({draft,phone}){
  const [items,setItems]=useState(draft.items)
  const [date,setDate]=useState(draft.deadline)
  const [assignment,assign]=useState(draft.amount?'':'manual')
  const [cost,setCost]=useState('')
  const [income,setIncome]=useState('')
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  const lock=useRef(false)
  const plan=combinedPlan(items,date)
  const costs=cost==='0'?0:rupees(cost)
  const needed=plan&&costs!==null?Math.round((plan.monthly+costs)*100)/100:null
  const gap=needed!==null&&rupees(income)?Math.round((needed-rupees(income))*100)/100:null
  function edit(i,key,value){
    setNotice('')
    setItems(old=>old.map((r,j)=>j===i?{...r,[key]:value}:r))
  }
  async function confirm(i){
    const row=items[i]
    if(lock.current||row.done||!assignment||!combinedPlan([row],date)||!phone||localStorage.getItem('mv_phone')!==phone)return
    setBusy(true);lock.current=true;setNotice('')
    try{
      const existing=await api.getGoalHistory(phone)
      if(existing.some(g=>g.status==='active'&&g.name.trim().toLowerCase()===row.name.trim().toLowerCase())){
        setNotice('This goal already exists. Open Goals to review its name and amount.');return
      }
      if(localStorage.getItem('mv_phone')!==phone)return
      const created=await api.addGoal(phone,row.name.trim(),'🎯',rupees(row.target),date,rupees(row.saved)||0)
      if(!created?.id)throw Error()
      edit(i,'done',true)
    }catch{setNotice('Save unconfirmed. Check Goals before retrying.')}
    finally{lock.current=false;setBusy(false)}
  }
  return <section className="coach-card goal-basket" aria-label="Plan multiple goals">
    <strong>{items.length} goals · Separate targets</strong>
    {draft.amount&&<label>Where does {money(draft.amount)} belong?
      <select value={assignment} disabled={busy||items.some(r=>r.done)} onChange={e=>{
        const value=e.target.value
        assign(value)
        setItems(old=>old.map((r,i)=>({...r,target:String(i)===value?draft.amount:String(i)===assignment&&r.target===draft.amount?'':r.target})))
      }}>
        <option value="">Choose before saving</option>
        {draft.items.map((r,i)=><option key={i} value={i}>{r.name}</option>)}
        <option value="total">Combined target</option><option value="manual">Enter amounts myself</option>
      </select>
    </label>}
    {assignment==='total'&&<small>Split {money(draft.amount)} across the goals. Assigned so far {money(items.reduce((n,r)=>n+(rupees(r.target)||0),0))}.</small>}
    <label>{tr("Target date")}<input type="date" min={ledgerDate(new Date())} value={date} disabled={busy||items.some(r=>r.done)} onChange={e=>setDate(e.target.value)}/></label>
    {items.map((r,i)=>{
      const one=combinedPlan([r],date)
      const splitOk=assignment!=='total'||(plan&&items.reduce((n,r)=>n+Math.round(rupees(r.target)*100),0)===Math.round(draft.amount*100))
      return <fieldset className="basket-row" key={r.index} disabled={busy||r.done||!assignment}>
        <label>{i+1}. {tr('Goal name')}<input aria-label={'Goal '+(i+1)} value={r.name} maxLength={48} onChange={e=>edit(i,'name',e.target.value)}/></label>
        <div className="coach-pair">{[['target','Target ₹'],['saved','Saved ₹']].map(([key,label])=><label key={key}>{tr(label)}
          <input aria-label={r.name+' '+label} inputMode="decimal" value={r[key]} placeholder={key==='target'?'Amount':'0'} onChange={e=>edit(i,key,e.target.value)}/>
        </label>)}</div>
        {one&&<small>{money(one.daily)}/day · {money(one.monthly)}/month</small>}
        <button className="coach-confirm" disabled={!one||!splitOk||!r.name.trim()} onClick={()=>confirm(i)}>{r.done?'✓ Saved':'Save'} {r.name}</button>
      </fieldset>
    })}
    <div className="coach-pair"><label>{tr("Take-home / mo ₹")}<input inputMode="decimal" value={income} onChange={e=>setIncome(e.target.value)}/></label>
    <label>{tr("Outgo / mo ₹")}<input inputMode="decimal" value={cost} onChange={e=>setCost(e.target.value)}/></label></div>
    {plan?<div className="coach-total" aria-live="polite">
      <strong>{money(plan.left)} left together</strong>
      <span>{money(plan.daily)}/day or {money(plan.monthly)} across each of {plan.months} calendar months, including this month.</span>
      {needed!==null&&<span>Take-home needed {money(needed)}/month</span>}
      {gap!==null&&<span>{money(Math.abs(gap))}{gap>0?' short each month. Try a later date before saving.':' left per month.'}</span>}
    </div>:<small>Add a date and each remaining target to see the combined plan. No investment growth assumed.</small>}
    {notice&&<span role="alert">{notice}</span>}
    <Link to="/goals">Open goals →</Link>
  </section>
}
