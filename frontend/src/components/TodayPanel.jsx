import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, ChevronRight, Search, Sparkles, Target, TrendingUp, User, Zap } from 'lucide-react'
import { t, tr, getLang } from '../lib/i18n'
import { getGreetingKey, getCategoryIcon, formatINR as money } from '../lib/utils'
import { ledgerDate } from '../lib/account'
import { goalPlan } from '../lib/rhythm'
import { useNotificationStore } from '../stores'
import { android } from '../lib/platform'
import { dailyTime } from '../lib/dailyReminder'
import { api } from '../lib/supabase'

export function BudgetRing({spent, budget}) {
  const ratio = budget ? Math.max(0,spent / budget) : 0
  const used = Math.min(100,ratio * 100)
  const pct = ratio > 1 ? Math.ceil(ratio * 100) : Math.floor(used + 1e-9)
  return <span className="budget-dial" data-over={ratio > 1} aria-hidden="true">
    <svg viewBox="0 0 100 100">
      <circle cx="50" cy="50" r="43" stroke="currentColor" opacity=".10"/>
      <circle cx="50" cy="50" r="43" pathLength="100" stroke="var(--ring)" strokeLinecap="round"
        strokeDasharray={used+' 100'} opacity={used ? 1 : 0}/>
    </svg>
    <b>{!budget ? '—' : pct>999 ? '999%+' : pct+'%'}</b>
    <small>{tr(ratio>1?'Over':'Used')}</small>
  </span>
}

function ReminderLine() {
  const [time,setTime] = useState('')
  const nav = useNavigate()
  useEffect(() => {
    let active = true
    if (android) dailyTime().then(v => { if (active) setTime(v) }).catch(()=>{})
    return () => { active = false }
  },[])
  return <button className="pane reminder-line" onClick={()=>nav(android?'/notification-settings':'/reminders')}>
    <i data-active={!!time}/>{time} {tr('Daily reminder')}<small>{time ? tr('Active') : tr('Set reminder')}</small>
  </button>
}

function Investments({phone}) {
  const nav = useNavigate()
  const [summary,set] = useState(null)
  useEffect(()=>{
    let active = true
    api.investmentSnapshot(phone).then(rows=>{
      if (!active) return
      const total = key => rows.reduce((sum,r)=>sum + Math.round(Number(r[key] ?? r.invested_amount ?? 0) * 100),0)
      const cost = total('invested_amount'), value = total('current_value')
      set({count:rows.length, value:value/100, delta: cost ? (value-cost)*100/cost : null})
    }).catch(()=>{ if(active)set({failed:true}) })
    return ()=>{ active=false }
  },[phone])
  const delta = summary?.delta
  return <button className="pane holdings" onClick={()=>nav('/portfolio')}>
    <span><small>{tr('Portfolio snapshot')}</small>
      <b>{!summary ? '…' : summary.failed ? tr('View portfolio') : summary.count ? money(summary.value) : tr('Add investments')}</b>
    </span>
    <span>{delta!=null && <small className={delta<0?'loss':'gain'}>{delta>0?'+':''}{delta.toFixed(1)}%</small>}<TrendingUp size={23}/></span>
  </button>
}

export default function TodayPanel({name, phone, data, income, budget, spent, left, savings, goal, tip}) {
  const nav=useNavigate()
  const unread=useNotificationStore(s=>s.unreadCount)
  const recent=(data.recent_transactions || []).filter(r=>r.type==='expense' && Number.isFinite(Date.parse(r.created_at)) &&
    ledgerDate(r.created_at)===data.routine.today).slice(0,4)
  const label=tr(!budget?'Spent':left<0?'Over today’s limit':'Left today')
  const progress=goal ? Math.min(100, Math.max(0,goalPlan(goal).percent)) : 0
  const ta=getLang()==='ta'
  return <>
    <header className="day-heading">
      <div><span>{t(getGreetingKey())} <button onClick={()=>nav('/chat')}><Sparkles size={12}/> Viya AI</button></span>
        <h1>{ta?'வணக்கம்':'Hey'} {name.trim().split(/\s+/)[0]}</h1>
      </div>
      <button aria-label={tr('Search')} onClick={()=>nav('/search')}><Search size={18}/></button>
      <button aria-label={tr('Notifications')} onClick={()=>nav('/notifications')}><Bell size={18}/>{unread>0 && <i/>}</button>
      <button aria-label={t('profile')} onClick={()=>nav('/profile')}><User size={18}/></button>
    </header>
    <section className="daily-grid">
      <div className="primary-day">
        <button className="pane today-tile" onClick={()=>nav('/budget')}>
          <span className="day-caption"><small>{ta?'இன்றைய செலவு':'Today’s budget'}</small><em>{tr('Income logged')} · {money(income)}</em></span>
          <span className="day-body">
            <span className="day-amount">
              <span><b key={left ?? spent}>{money(budget ? Math.abs(left) : spent)}</b> {label}</span>
              <span>{budget ? tr('Daily Budget')+' · '+money(budget) : tr('Set daily budget')+' →'}</span>
              <span className="day-kpis">
                <span><small>{ta?'இன்று செலவு':'Spent today'}</small><strong>{money(spent)}</strong></span>
                <span className={savings<0?'loss':'gain'}><small>{ta?'மாத நிகரம்':'Month net'}</small><strong>{money(savings)}</strong></span>
              </span>
            </span>
            <BudgetRing spent={spent} budget={budget}/>
          </span>
        </button>
        <button className="pane prompt-line" onClick={()=>nav(tip.to)}>
          <span><Zap size={16}/></span><span>{tr(tip.text)}</span><ChevronRight size={16}/>
        </button>
        <ReminderLine/>
      </div>
      <div className="priority-day">
        <button className="pane day-goal" onClick={()=>nav('/goals')}>
          <span>{tr('My goals')}<small>{goal?.deadline || tr('Goals')+' ↗'}</small></span>
          <span><i>{goal?.icon || <Target size={19}/>}</i>
            <span><b>{goal?.name || tr('Plan a purchase')}</b>
              <span>{goal ? money(goal.current_amount)+' / '+money(goal.target_amount) : tr('Set a savings goal')}</span>
              {goal && <span className="funding"><i style={{width:progress+'%'}}/></span>}
            </span>{goal && <strong>{progress}%</strong>}
          </span>
        </button>
        <Investments phone={phone}/>
      </div>
    </section>
    <section className="spent-list">
      <header><h2>{ta?'இன்றைய செலவுகள்':'Today’s expenses'}</h2>
        <button onClick={()=>nav('/expenses')}>{tr('See All')} ↗</button></header>
      {recent.map((r,i)=><button key={r.id||i} className="pane day-entry" onClick={()=>nav('/expenses')}>
        <i>{getCategoryIcon(r.category)}</i><span><b>{r.description || r.category}</b>
          <small>{r.category} · {new Date(/(?:Z|[+-]\d\d:?\d\d)$/.test(r.created_at)?r.created_at:r.created_at+'Z').toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'numeric',minute:'2-digit'})}</small>
        </span><strong>−{money(r.amount)}</strong></button>)}
      {!recent.length && <button className="pane day-entry" onClick={()=>nav('/expenses?add=1')}>{spent ? tr('Review expenses') : tr('Log your first expense today')} <ChevronRight size={16}/></button>}
    </section>
  </>
}
