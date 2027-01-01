import {tr} from '../lib/i18n'
import GoalBasket from './GoalBasket'
import { useState, useRef, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Bell, CheckCircle, Target } from 'lucide-react'
import { api } from '../lib/supabase'
import { android } from '../lib/platform'
import { dailyTime, setDaily, cancelDaily } from '../lib/dailyReminder'
import { ledgerMonth, totals } from '../lib/account'
import { monthlyRoom, rupees, forecast, encouragement, calendarInvite } from '../lib/coach'
import { formatINR as money } from '../lib/utils'
import { goalPlan } from '../lib/rhythm'
import './CoachCard.css'

function DailyPrompt({initial}){
  const [time,setTime]=useState(initial||'20:30')
  const [active,setActive]=useState('')
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(android)
  useEffect(()=>{
    if(!android)return
    dailyTime().then(t=>{setActive(t);if(t&&!initial)setTime(t)})
      .catch(()=>setNotice('Could not read reminders. Check Android settings.')).finally(()=>setBusy(false))
  },[initial])
  async function schedule(off=false){
    setBusy(true)
    try{
      if(!android){
        const url=URL.createObjectURL(new Blob([calendarInvite(time)],{type:'text/calendar;charset=utf-8'}))
        const link=document.createElement('a')
        link.href=url
        link.download='Viya-daily.ics'
        link.click()
        setTimeout(()=>URL.revokeObjectURL(url),2000)
        setNotice('Open the downloaded file in Calendar and enable alerts. Remove the event there to stop.')
      }else{
        if(off)await cancelDaily()
        else await setDaily(time)
        setActive(off?'':time)
        setNotice(off?'Reminder off.':'Daily reminder scheduled on this phone. Android may delay delivery.')
      }
    }catch{
      if(android)setActive(await dailyTime().catch(()=>''))
      setNotice('Could not confirm the reminder. Check permissions and try again.')
    }finally{setBusy(false)}
  }
  return <div className="coach-alert">
    <label><Bell size={15}/> {tr("Daily check-in")}
      <input aria-label="Daily check-in time" type="time" value={time} onChange={e=>setTime(e.target.value)}/>
    </label>
    <small>{android ? (active?'One daily reminder at '+active+'. A new time replaces it.':'Phone time. No amounts or names on the lock screen.'):'Import into your calendar for a daily reminder in local time.'}</small>
    <button disabled={!time||busy||active===time} onClick={()=>schedule()}>{android?(active?'Update time':'Enable reminder'):'Download calendar reminder'}</button>
    {android&&active&&<button disabled={busy} onClick={()=>schedule(true)}>Turn off</button>}
    <div role="status">{notice}</div>
  </div>
}

function GoalState({goal}){
  const status=goalPlan(goal)
  return <div className="coach-total">
    <strong>{goal.name} · {status.percent}%</strong>
    <progress value={status.percent} max="100" aria-label={goal.name+' progress'}/>
    <span>{money(goal.current_amount)} saved · {money(status.remaining)} left</span>
    <small>{encouragement(goal)}</small>
  </div>
}

export default function CoachCard({draft,phone,openPlans}){
  const [f,set]=useState(draft)
  const [saved,finish]=useState(null)
  const [error,warn]=useState('')
  const [busy,setBusy]=useState(false)
  const lock=useRef(false)
  const request=useRef(null)
  const {kind}=f
  useEffect(()=>{
    if(kind!=='plan'||saved||busy||!openPlans)return
    openPlans.set(draft,f)
    return ()=>{openPlans.delete(draft)}
  },[draft,f,kind,saved,busy,openPlans])
  const plan=kind==='plan'?forecast(f):null
  const amount=rupees(f.amount)
  const room=monthlyRoom(f.income,f.cost)
  const [basis,setBasis]=useState('')
  async function fillMonth(){
    if(lock.current)return
    lock.current=true
    setBusy(true)
    try{
      const when=ledgerMonth(-1)
      const entries=await api.monthTransactions(phone,when)
      const {income,expense}=totals(entries,when)
      if(!income&&!expense){setBasis('No entries last month. Enter your estimates above.');return}
      set(prev=>({...prev,income:prev.income||income||'',cost:prev.cost||expense||''}))
      setBasis('Blank fields filled from last month’s logged entries. Check for missing income or expenses.')
    }catch{setBasis('Could not load last month. You can still enter amounts.')}
    finally{lock.current=false;setBusy(false)}
  }
  const goals=f.goals||[]
  const selected=goals.find(g=>String(g.id)===String(f.goalId))
  const active=goals.filter(g=>g.status==='active')
  const patch=(field,value)=>{warn('');set(before=>({...before,[field]:value}))}
  function field(key,label,hint='',numeric=false){
    return <label>{tr(label)}<input value={f[key]??''} placeholder={hint} maxLength={numeric?18:60}
      inputMode={numeric?'decimal':'text'} onChange={e=>patch(key,e.target.value)}/></label>
  }
  async function confirm(){
    if(lock.current||saved)return
    if(!phone||localStorage.getItem('mv_phone')!==phone){warn('Session changed. Sign in again.');return}
    lock.current=true
    setBusy(true)
    warn('')
    try{
      let row
      if(kind==='plan'&&plan&&f.name.trim()){
        const existing=await api.getGoalHistory(phone)
        const match=existing.find(g=>g.status==='active'&&g.name.trim().toLowerCase()===f.name.trim().toLowerCase())
        if(match){warn('That goal already exists. Check its progress or use a different name.');return}
        if(localStorage.getItem('mv_phone')!==phone)return
        row=await api.addGoal(phone,f.name.trim(),'🎯',plan.target,plan.deadline,plan.saved)
      }else if(kind==='progress'&&selected&&amount){
        row=await api.addToGoal(selected.id,amount,selected)
        if(!row){warn('Could not confirm that contribution. Refresh your goals before trying again.');return}
      }else if(kind==='entry'&&amount){
        const signature=JSON.stringify([f.income,amount,f.category,f.note])
        if(request.current?.signature!==signature)request.current={signature,id:crypto.randomUUID()}
        row=await api[f.income?'addIncome':'addExpense'](phone,amount,f.category,f.note,request.current.id)
      }else if(kind==='habit'&&f.name.trim()){
        row=await api.addHabit(phone,f.name.trim(),'✅')
      }
      if(!row?.id)throw Error()
      finish(row)
    }catch{warn('I couldn’t confirm the save. Check the app before retrying.')}
    finally{lock.current=false;setBusy(false)}
  }
  if(kind==='basket')return <GoalBasket draft={draft} phone={phone}/>
  const button=(text,disabled)=><button className="coach-confirm" disabled={busy||disabled} onClick={confirm}>{busy?'Saving…':tr(text)}</button>
  const dest=kind==='entry'?'/expenses':kind==='habit'?'/habits':'/goals'
  return <section className="coach-card" aria-label="Viya coach">
    {saved ? <>
      <strong role="status"><CheckCircle size={17}/> {kind==='entry'?(f.income?'Income logged':'Expense logged'):kind==='habit'?'Habit ready':kind==='plan'?'Goal saved':'Progress saved'}</strong>
      {(kind==='plan'||kind==='progress')&&<GoalState goal={saved}/>}
      {kind==='entry'&&<span>{money(saved.amount)} · {saved.category}</span>}
      {kind==='habit'&&<small>Start small. Check off “{saved.name}” once today.</small>}
    </>: <fieldset disabled={busy}>
      {kind==='plan'&&<>
        <strong><Target size={16}/> {tr("Plan a purchase")}</strong>
        {field('name','Goal name','Bike or holiday')}
        <div className="coach-pair">{field('target','Total price ₹','60,000',true)}{field('saved','Already saved ₹','0',true)}</div>
        <div className="coach-pair">{field('count','Save over','6',true)}
          <label>Period<select value={f.period} onChange={e=>patch('period',e.target.value)}><option value="months">{tr("Months")}</option><option value="days">{tr("Days")}</option></select></label>
        </div>
        <div className="coach-pair">{field('income','Take-home / mo ₹','Optional',true)}{field('cost','Outgo / mo ₹','All expenses',true)}</div>
        {(!f.cost||!f.income)&&<button onClick={fillMonth}>Fill blanks from last month</button>}
        {basis&&<small role="status">{basis}</small>}
        {room!==null&&<span>{money(Math.abs(room))}{room>=0?' available after stated costs each month.':' short before saving each month.'}</span>}
        {plan?<div className="coach-total" aria-live="polite">
          <strong>{money(plan.perDay)}/day{plan.monthly!==null?' or '+money(plan.monthly)+'/month':''}</strong>
          <span>{money(plan.remaining)} left · {plan.days} days through {plan.deadline}</span>
          {plan.need!==null?<span>Take-home needed: {money(plan.need)}/month.</span>:<small>{f.period==='days'?'Use months to compare monthly take-home.':'Include bills, essentials and other commitments in outgo to estimate required income.'}</small>}
          {plan.gap!==null&&<small>{plan.gap>0?money(plan.gap)+' short each month. '+(plan.alternative?'Try '+plan.alternative+' months at your current surplus.':'Revisit the price or monthly costs first.'):money(-plan.gap)+' left per month after your stated costs and this goal.'}</small>}
          {plan.alternative&&plan.alternative<=120&&<button onClick={()=>patch('count',plan.alternative)}>Use {plan.alternative} months</button>}
        </div>:<small>Enter a price above your savings and a whole number of months (1–120) or days (1–3,650).</small>}
        <small>Only the goal, saved amount and deadline are recorded. This does not move money or log income.</small>
        {button('Save goal',!plan||!f.name.trim())}
      </>}
      {kind==='entry'&&<>
        <strong>{f.income?'Received income':'Paid expense'} · Today</strong>
        {field('amount','Amount ₹','',true)}
        {field('category','Category')}
        {field('note','Note')}
        {button(f.income?'Log income':'Log expense',!amount||!f.category.trim())}
      </>}
      {kind==='habit'&&<>{field('name','Daily habit','Read for 10 minutes')}{button('Track habit',!f.name.trim())}</>}
      {kind==='progress'&&<>
        {!goals.length&&<small>No goals yet. Try “Bike ₹60,000 in 6 months”.</small>}
        {goals.length>0&&<label>Choose a goal<select value={f.goalId??''} onChange={e=>patch('goalId',e.target.value)}>
          <option value="">Select a goal</option>{goals.map(g=><option key={g.id} value={g.id}>{g.name} · {goalPlan(g).percent}%</option>)}
        </select></label>}
        {selected&&<GoalState goal={selected}/>}
        {selected?.status==='active'&&<>
          {field('amount','Amount you actually saved ₹','0',true)}
          {amount>goalPlan(selected).remaining&&<small>That exceeds the amount left.</small>}
          {button('Record savings',!amount||amount>goalPlan(selected).remaining)}
          <small>Updates this goal only. No expense or transfer.</small>
        </>}
        {!active.length&&goals.length>0&&<small>All these goals are complete. Ready for another?</small>}
      </>}
    </fieldset>}
    {error&&<div role="alert">{error}</div>}
    {kind!=='reminder'&&<Link to={dest}>Open {dest.slice(1)} →</Link>}
    {(saved&&kind!=='entry'||kind==='reminder'||kind==='progress')&&<DailyPrompt initial={f.time}/>}
  </section>
}
