import {android} from '../lib/platform'
import {formatINR} from '../lib/utils'
import {billWindow} from '../lib/digest'
import {reminderCalendar,downloadCalendar} from '../lib/checkin'
import {tr} from '../lib/i18n'
import {dueOn,nextReminder} from '../lib/checkin'
import {homeSummary} from '../lib/rhythm'
import {useToast} from '../components/Toast'
import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../lib/store'
import { api } from '../lib/supabase'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Bell, Plus, Clock, Calendar, Trash2, Repeat, Sun,
  X, Smartphone, MessageCircle, AlarmClock, ChevronRight,
  AlertTriangle, Flame, CreditCard, Target, Sparkles,
} from 'lucide-react'

/* ─── Constants ──────────────────────────────────────────────── */

const PRESETS = [
  { icon: '💸', title: 'Track Daily Expenses',  desc: 'Log your spending before bed',             freq: 'daily',   time: '21:30' },
  { icon: '💧', title: 'Drink Water',            desc: 'Take a short water break',    freq: 'daily',   time: '08:00' },
  { icon: '📊', title: 'Weekly Finance Review',  desc: 'Check your spending & goals every week',   freq: 'weekly',  time: '10:00', weekday: 'Sunday' },
  { icon: '💳', title: 'Pay Credit Card',        desc: "Don't miss payment deadlines",             freq: 'monthly', time: '09:00', month_date: 1 },
  { icon: '🎯', title: 'Goal Check-in',          desc: 'Review your savings progress',             freq: 'weekly',  time: '18:00', weekday: 'Friday' },
  { icon: '🏃', title: 'Morning Workout',        desc: 'Stay consistent with your fitness habit',  freq: 'daily',   time: '06:30' },
  { icon: '🧘', title: 'Evening Reflection',     desc: 'Mindful moment before sleep',              freq: 'daily',   time: '22:00' },
  { icon: '📱', title: 'SIP Reminder',           desc: 'Check your monthly SIP investment status', freq: 'monthly', time: '09:00', month_date: 5 },
]

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

const FREQ_OPTIONS = [
  { v: 'daily',   l: 'Daily',     icon: <Sun size={12} /> },
  { v: 'weekly',  l: 'Weekly',    icon: <Calendar size={12} /> },
  { v: 'monthly', l: 'Monthly',   icon: <Repeat size={12} /> },
  { v: 'once',    l: 'One-time',  icon: <Clock size={12} /> },
]

const EMPTY_FORM = {
  title: '', desc: '', freq: 'daily', time: '09:00',
  weekday: 'Monday', month_date: 1, fire_date: '',
}

/* ─── Helpers ────────────────────────────────────────────────── */

function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}

function scheduleText(r) {
  r={...r,time:String(r.time||'').slice(0,5)}
  if (r.freq === 'daily')   return `Every day at ${r.time}`
  if (r.freq === 'weekly')  return `Every ${r.weekday || 'week'} at ${r.time}`
  if (r.freq === 'monthly') return `${ordinal(r.month_date || 1)} of every month at ${r.time}`
  if (r.freq === 'once' && r.fire_date) return `Once on ${fmtDate(r.fire_date)} at ${r.time}`
  return r.freq
}

function fmtDate(iso) {
  if (!iso) return ''
  const d = new Date(iso + 'T00:00:00')
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

function nextFire(r) {
  const next=nextReminder(r)
  return next?next.toLocaleString(document.documentElement.lang||'en-IN',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'No upcoming reminder'
}

function freqColor(freq) {
  if (freq === 'daily')   return 'var(--primary)'
  if (freq === 'weekly')  return 'var(--cyan, #22D3EE)'
  if (freq === 'once')    return '#f59e0b'
  return 'var(--violet, #5514FF)'
}

function freqBadgeClass(freq) {
  if (freq === 'weekly')  return 'rm-badge rm-badge--cyan'
  if (freq === 'monthly') return 'rm-badge rm-badge--violet'
  if (freq === 'once')    return 'rm-badge rm-badge--amber'
  return 'rm-badge'
}

/* ─── Smart Alerts — system-detected nudges, not manual reminders ──
   Computed live from budget / habits / bills data, distinct from the
   user-scheduled reminders above. Dismissed per-day via localStorage. */

function todayKey(now=new Date()) {
  return [now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-')
}

function getDismissed() {
  try { return JSON.parse(localStorage.getItem(`mv_alerts_dismissed_${todayKey()}`) || '[]') }
  catch { return [] }
}

function dismissAlert(id) {
  const list = getDismissed()
  if (!list.includes(id)) list.push(id)
  localStorage.setItem(`mv_alerts_dismissed_${todayKey()}`, JSON.stringify(list))
}

function computeSmartAlerts({ userData, habits, checkins, bills }) {
  const alerts = []
  const dismissed = getDismissed()
  const hour = new Date().getHours()

  /* Over-budget today */
  const todaySpent=homeSummary(userData).todaySpent
  const dailyBudget = Number(userData?.daily_budget)
  if (dailyBudget>0 && todaySpent > dailyBudget) {
    alerts.push({
      id: 'over-budget',
      icon: <AlertTriangle size={17} />,
      color: '#ff5050',
      title: `Over budget by ${formatINR((Math.round(todaySpent*100)-Math.round(dailyBudget*100))/100)}`,
      desc: `You've spent ${formatINR(todaySpent)} of your ${formatINR(dailyBudget)} daily budget today.`,
      cta: 'Review expenses', to: '/expenses',
    })
  }

  /* Incomplete habits — only nudge in the evening (after 6pm) */
  if (hour >= 18 && habits?.length) {
    const doneIds = new Set((checkins || []).map(c => c.habit_id))
    const pending = habits.filter(h => !doneIds.has(h.id))
    if (pending.length) {
      const atRisk = pending.filter(h => (h.current_streak || 0) >= 3)
      alerts.push({
        id: 'habits-pending',
        icon: <Flame size={17} />,
        color: '#FF9500',
        title: `${pending.length} habit${pending.length > 1 ? 's' : ''} not done today`,
        desc: atRisk.length
          ? `${atRisk.map(h => h.name).slice(0, 2).join(', ')} — don't break your streak!`
          : pending.map(h => h.name).slice(0, 3).join(', '),
        cta: 'Check in now', to: '/habits',
      })
    }
  }

  /* Bills due within 2 days or overdue */
  const {upcoming:dueSoon,late:overdue}=billWindow(bills||[],userData.routine.today)
  if (dueSoon.length) {
    alerts.push({
      id: 'bills-due',
      icon: <CreditCard size={17} />,
      color: overdue.length ? '#ff5050' : '#f59e0b',
      title: overdue.length
        ? `${overdue.length} bill${overdue.length > 1 ? 's' : ''} overdue`
        : `${dueSoon.length} bill${dueSoon.length > 1 ? 's' : ''} due soon`,
      desc: (overdue.length?overdue:dueSoon).map(b => b.name).slice(0, 3).join(', '),
      cta: 'Review bills', to: '/bills',
    })
  }

  return alerts.filter(a => !dismissed.includes(a.id))
}

/* ─── Toggle ─────────────────────────────────────────────────── */

function Toggle({ on, onToggle, label }) {
  return (
    <button
      onClick={onToggle}
      className="rm-toggle"
      data-on={on ? 'true' : 'false'}
      aria-label={label} aria-checked={on}
      role="switch"
    >
      <span className="rm-toggle-thumb" />
    </button>
  )
}

/* ─── Main Component ─────────────────────────────────────────── */

export default function Reminders() {
  const { phone } = useApp()
  const nav = useNavigate()
  const toast=useToast()
  const lock=useRef(false)
  const [reminders, setReminders] = useState([])
  const [loading, setLoading]     = useState(true)
  const [showAdd, setShowAdd]     = useState(false)
  const [form, setForm]           = useState(EMPTY_FORM)
  const [saving, setSaving]       = useState(false)
  const [failed,setFailed]=useState(false)
  const [confirmId,setConfirmId]=useState(null)
  const [clock,setClock]=useState(()=>new Date())
  const [smartAlerts, setSmartAlerts] = useState([])
  const [notifPerm, setNotifPerm] = useState(
    typeof Notification !== 'undefined' ? Notification.permission : 'default'
  )
  // Tracks which reminder IDs already fired today (id -> 'YYYY-MM-DD'), so
  // the 30s poll below can't double-fire the same reminder across ticks.
  const firedTodayRef = useRef({})

  /* Load on mount */
  useEffect(() => { if (phone) { load(); loadSmartAlerts() } }, [phone])

  /* Foreground reminder alerts only. */
  useEffect(() => {
    function tick(){
      setClock(new Date())
      if (typeof Notification==='undefined' || !reminders.length || Notification.permission !== 'granted') return
      const now = new Date()
      const todayStr = todayKey(now)
      reminders.filter(r => r.enabled).forEach(r => {
        if (firedTodayRef.current[r.id] === todayStr) return
        if (!dueOn(r, todayStr)) return
        const [h, m] = (r.time || '09:00').split(':').map(Number)
        const t = new Date(); t.setHours(h, m, 0, 0)
        if (now - t >= 0 && now - t < 60000) {
          try{new Notification('Viya reminder', {
            body: 'Open Viya to review your reminder.',
            icon: '/logo-192.png?v=510', tag: `rc-${r.id}`,
          })}catch{setNotifPerm("unsupported");return}
          firedTodayRef.current[r.id] = todayStr
        }
      })
    }
    tick()
    const id=setInterval(tick,30000)
    window.addEventListener('focus',tick)
    return ()=>{clearInterval(id);window.removeEventListener('focus',tick)}
  }, [reminders])

  const load = async () => {
    setLoading(true)
    try{
      const data=await api.getUserReminders(phone)
      setReminders(data)
      setFailed(false)
    }catch{setFailed(true)}
    finally{setLoading(false)}
  }

  const loadSmartAlerts = async () => {
    try {
      const [userData, habits, checkins, bills] = await Promise.all([
        api.home(), api.getHabits(phone), api.getCheckins(phone), api.getBills(phone),
      ])
      setSmartAlerts(computeSmartAlerts({ userData, habits, checkins, bills }))
    } catch { setSmartAlerts([]) }
  }

  const handleDismissAlert = (id) => {
    dismissAlert(id)
    setSmartAlerts(prev => prev.filter(a => a.id !== id))
  }

  const requestNotif = async () => {
    try{setNotifPerm(await Notification.requestPermission())}catch{toast.show('Check notification permission in settings.','error')}
  }

  const addReminder = async (preset = null) => {
    let data
    if (preset) {
      data = {
        phone, title: preset.title, description: preset.desc, icon: preset.icon,
        freq: preset.freq, time: preset.time,
        weekday: preset.weekday || null,
        month_date: preset.month_date || null,
        fire_date: null, enabled: true,
      }
    } else {
      if (!form.title.trim()) return
      data = {
        phone, title: form.title.trim(), description: form.desc.trim(), icon: '⏰',
        freq: form.freq, time: form.time,
        weekday: form.freq === 'weekly' ? form.weekday : null,
        month_date: form.freq === 'monthly' ? form.month_date : null,
        fire_date: form.freq === 'once' ? form.fire_date : null,
        enabled: true,
      }
      if (form.freq === 'once' && !form.fire_date) return
    }
    if(lock.current)return
    if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(data.time))return toast.show('Choose a time.','error')
    if(data.freq==='once' && new Date(data.fire_date+'T'+data.time)<=new Date())return toast.show('Choose a future time.','error')
    if(reminders.some(r=>r.title.trim().toLowerCase()===data.title.toLowerCase()&&r.time.slice(0,5)===data.time&&r.freq===data.freq&&
       (r.weekday||null)===data.weekday&&(r.month_date||null)===data.month_date&&(r.fire_date||null)===data.fire_date)){
      return toast.show('This reminder already exists.','warning')
    }
    lock.current=true
    setSaving(true)
    try{
      const row=await api.createUserReminder(data)
      if(!row?.id)return toast.show('Could not save. Please try again.','error')
      setReminders(old=>[...old,row].sort((a,b)=>a.time.localeCompare(b.time)))
      setForm(EMPTY_FORM);setShowAdd(false)
      toast.show('Reminder saved')
    }finally{setSaving(false);lock.current=false}
  }

  function download(r){
    try{
      downloadCalendar(reminderCalendar(r),'Viya-reminder.ics')
      toast.show('Open the file in Calendar and save it.','success')
    }catch{toast.show('Check the next reminder time and try again.','error')}
  }
  const removeReminder = async (id) => {
    if(id!==confirmId){setConfirmId(id);return}
    setConfirmId(null)
    delete firedTodayRef.current[id]
    if(!await api.deleteUserReminder(id))return toast.show('Could not delete reminder.','error')
    load()
  }

  const toggleReminder = async (id, current) => {
    if(!await api.updateUserReminder(id,{enabled:!current}))return toast.show('Could not update reminder.','error')
    load()
  }

  const next=new Map(reminders.map(r=>[r.id,nextReminder(r,clock)]))
  const sorted=[...reminders].sort((a,b)=>(next.get(a.id)?.getTime()??Infinity)-(next.get(b.id)?.getTime()??Infinity))
  const active=sorted.filter(r=>next.get(r.id))
  const activeCount=active.length
  const todayISO = todayKey()

  return (
    <div className="page page-padded reminders-view">

      {/* ── Add Reminder Modal ── */}
      <AnimatePresence>
        {showAdd && (
          <motion.div className="modal-overlay"
            onClick={() => setShowAdd(false)}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          >
            <motion.div className="rm-modal"
              onClick={e => e.stopPropagation()}
              initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }}
              transition={{ type: 'spring', damping: 26, stiffness: 280 }}
            >
              <div className="rm-modal-hdr">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <AlarmClock size={18} style={{ color: 'var(--primary)' }} />
                  <span className="rm-modal-title">{tr("New Reminder")}</span>
                </div>
                <button className="modal-close" onClick={() => setShowAdd(false)}><X size={16} /></button>
              </div>

              <div className="rm-modal-body">

                {/* Quick presets */}
                {PRESETS.filter(p => !reminders.some(r => r.title === p.title)).length > 0 && (
                  <>
                    <div className="rm-section-label">Quick presets</div>
                    <div className="rm-presets">
                      {PRESETS.filter(p => !reminders.some(r => r.title === p.title))
                        .slice(0, 6)
                        .map((p, i) => (
                          <button key={i} className="rm-preset-chip" onClick={() => addReminder(p)}>
                            <span>{p.icon}</span>
                            <span>{p.title}</span>
                          </button>
                        ))
                      }
                    </div>
                    <div className="rm-or-divider"><span>or create custom</span></div>
                  </>
                )}

                {/* Title */}
                <input
                  className="input-field"
                  placeholder="What do you want to be reminded about?"
                  value={form.title}
                  onChange={e => setForm({ ...form, title: e.target.value })}
                  autoFocus
                />

                {/* Note */}
                <input
                  className="input-field"
                  placeholder="Add a note (optional)"
                  value={form.desc}
                  onChange={e => setForm({ ...form, desc: e.target.value })}
                  style={{ marginTop: 8 }}
                />

                {/* Frequency selector */}
                <div className="rm-section-label" style={{ marginTop: 14 }}>{tr("Repeat")}</div>
                <div className="rm-freq-row">
                  {FREQ_OPTIONS.map(f => (
                    <button
                      key={f.v}
                      className={`rm-freq-btn ${form.freq === f.v ? 'rm-freq-btn--active' : ''}`}
                      onClick={() => setForm({ ...form, freq: f.v })}
                    >
                      {f.icon} {f.l}
                    </button>
                  ))}
                </div>

                {/* Day of week (weekly) */}
                {form.freq === 'weekly' && (
                  <>
                    <div className="rm-section-label" style={{ marginTop: 12 }}>Day of week</div>
                    <div className="rm-day-row">
                      {WEEKDAYS.map(d => (
                        <button
                          key={d}
                          className={`rm-day-btn ${form.weekday === d ? 'rm-day-btn--active' : ''}`}
                          onClick={() => setForm({ ...form, weekday: d })}
                        >
                          {d.slice(0, 3)}
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {/* Day of month (monthly) */}
                {form.freq === 'monthly' && (
                  <>
                    <div className="rm-section-label" style={{ marginTop: 12 }}>Day of month</div>
                    <div className="rm-daygrid">
                      {Array.from({ length: 31 }, (_, i) => i + 1).map(d => (
                        <button
                          key={d}
                          className={`rm-daygrid-btn ${form.month_date === d ? 'rm-daygrid-btn--active' : ''}`}
                          onClick={() => setForm({ ...form, month_date: d })}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                    <div className="rm-daygrid-hint">
                      Selected: <strong>{ordinal(form.month_date)}</strong> of every month
                      {form.month_date >= 29 && ' (shorter months fire on the last day)'}
                    </div>
                  </>
                )}

                {/* Specific date (once) */}
                {form.freq === 'once' && (
                  <>
                    <div className="rm-section-label" style={{ marginTop: 12 }}>{tr("Date")}</div>
                    <input
                      type="date"
                      className="input-field"
                      min={todayISO}
                      value={form.fire_date}
                      onChange={e => setForm({ ...form, fire_date: e.target.value })}
                    />
                  </>
                )}

                {/* Time */}
                <div className="rm-section-label" style={{ marginTop: 12 }}>{tr("Time")}</div>
                <div className="rm-time-row">
                  <Clock size={14} style={{ color: 'var(--text3)', flexShrink: 0 }} />
                  <input
                    type="time"
                    className="input-field"
                    value={form.time}
                    onChange={e => setForm({ ...form, time: e.target.value })}
                    style={{ flex: 1 }}
                  />
                </div>

                {/* Preview */}
                {form.title.trim() && (
                  <div className="rm-preview">
                    <span style={{ opacity: 0.6, fontSize: 11 }}>Preview</span>
                    <span style={{ fontWeight: 700 }}>⏰ {form.title}</span>
                    <span style={{ fontSize: 12, color: freqColor(form.freq) }}>
                      {scheduleText({ ...form, description: form.desc })}
                    </span>
                  </div>
                )}

                {/* CTA */}
                <button
                  className="btn-primary full"
                  onClick={() => addReminder()}
                  disabled={saving || !form.title.trim() || (form.freq === 'once' && !form.fire_date)}
                  style={{ marginTop: 14 }}
                >
                  {saving ? 'Saving…' : <><Bell size={14} /> {tr("Set Reminder")}</>}
                </button>

                <div className="rm-wa-hint">
                  <MessageCircle size={10} />
                  Check this reminder in Viya. Keep this screen open for browser alerts.
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Page Header ── */}
      <div className="page-header">
        <div className="header-left">
          <AlarmClock size={22} style={{ color: 'var(--primary)' }} />
          <h2>{tr("Reminders")}</h2>
        </div>
        <button
          className="btn-primary"
          style={{ padding: '8px 14px', fontSize: 13, gap: 5 }}
          onClick={() => setShowAdd(true)}
        >
          <Plus size={15} /> New
        </button>
      </div>

      {/* ── Stats Card ── */}
      <motion.div
        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
        className="rm-stats-card"
      >
        <div className="rm-stats-row">
          <div>
            <div className="rm-stats-num">{activeCount}</div>
            <div className="rm-stats-lbl">{tr("Active")}</div>
          </div>
          <div>
            <div className="rm-stats-num">{active.filter(r => r.freq === 'daily').length}</div>
            <div className="rm-stats-lbl">{tr("Daily")}</div>
          </div>
          <div>
            <div className="rm-stats-num">{active.filter(r => r.freq === 'weekly').length}</div>
            <div className="rm-stats-lbl">{tr("Weekly")}</div>
          </div>
          <div>
            <div className="rm-stats-num">{active.filter(r => r.freq === 'monthly').length}</div>
            <div className="rm-stats-lbl">{tr("Monthly")}</div>
          </div>
        </div>
        <div className="rm-stats-channels">
          <div className="rm-channel-pill">
            <Smartphone size={11} style={{ color: '#22D3EE' }} />
            <span>In-app alert</span>
          </div>
        </div>
        <p className="rm-stats-sub">
          {android?'Times use this phone’s clock. Set a separate daily alert in notification settings.':'Times use your device clock. Browser alerts require permission and this page open. Import a calendar file for alerts outside Viya. Delete imported events separately in Calendar.'}
        </p>
      </motion.div>

      {android&&<button className="btn-secondary" onClick={()=>nav('/notification-settings')}>Daily phone alert</button>}
      {/* ── Smart Alerts — auto-detected, not manually scheduled ── */}
      {smartAlerts.length > 0 && (
        <div className="rm-smart-section">
          <div className="rm-smart-hdr">
            <Sparkles size={13} style={{ color: 'var(--primary)' }} />
            <span>Smart Alerts</span>
          </div>
          <AnimatePresence>
            {smartAlerts.map(a => (
              <motion.div
                key={a.id}
                initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -30 }}
                className="rm-smart-card"
                style={{ borderColor: a.color + '40' }}
              >
                <div className="rm-smart-icon" style={{ color: a.color, background: a.color + '18' }}>
                  {a.icon}
                </div>
                <div className="rm-smart-body">
                  <div className="rm-smart-title">{a.title}</div>
                  <div className="rm-smart-desc">{a.desc}</div>
                </div>
                <div className="rm-smart-actions">
                  <button className="rm-smart-cta" style={{ color: a.color }} onClick={() => nav(a.to)}>
                    {a.cta} <ChevronRight size={12} />
                  </button>
                  <button className="rm-smart-dismiss" onClick={() => handleDismissAlert(a.id)}>
                    <X size={13} />
                  </button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* ── Notification Permission Banner ── */}
      {typeof Notification !== 'undefined' && notifPerm === 'default' && (
        <motion.div
          initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
          className="rm-notif-banner"
        >
          <Bell size={16} style={{ color: 'var(--primary)', flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 13 }}>Enable browser notifications</div>
            <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 2 }}>
              Get an alert while this page is open.
            </div>
          </div>
          <button
            className="btn-primary"
            style={{ padding: '7px 12px', fontSize: 12, flexShrink: 0 }}
            onClick={requestNotif}
          >
            Enable
          </button>
        </motion.div>
      )}

      {/* ── Reminder List ── */}
      {failed ? <button className="btn-secondary" onClick={load}>Couldn’t load reminders · Retry</button> : loading ? (
        <div>
          {[0, 1, 2].map(i => (
            <div key={i} className="skeleton" style={{ height: 76, borderRadius: 16, marginBottom: 10 }} />
          ))}
        </div>
      ) : reminders.length === 0 ? (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="empty-state">
          <AlarmClock size={52} className="empty-icon" style={{ margin: '0 auto 16px', display: 'block', color: 'var(--primary)', opacity: 0.5 }} />
          <h3>{tr("No reminders yet")}</h3>
          <p>
            Set reminders for bills, habits, goals, medicines, or anything you want.
            Review your schedule here each day.
          </p>
          <button className="btn-primary" style={{ margin: '0 auto' }} onClick={() => setShowAdd(true)}>
            <Plus size={15} /> Add Your First Reminder
          </button>
        </motion.div>
      ) : (
        <div className="rm-list">
          <AnimatePresence>
            {sorted.map((r, i) => (
              <motion.div
                key={r.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -40, transition: { duration: 0.2 } }}
                transition={{ delay: i * 0.04, type: 'spring', damping: 22, stiffness: 260 }}
                className={`rm-item ${r.enabled ? '' : 'rm-item--off'}`}
              >
                <div className="rm-item-left">
                  <div className="rm-item-icon">{r.icon || '⏰'}</div>
                  <div className="rm-item-body">
                    <div className="rm-item-title">{r.title}</div>
                    {r.description && (
                      <div className="rm-item-desc">{r.description}</div>
                    )}
                    <div className="rm-item-row">
                      <span className={freqBadgeClass(r.freq)}>{r.freq}</span>
                      <span className="rm-item-sched" style={{ color: freqColor(r.freq) }}>
                        {scheduleText(r)}
                      </span>
                    </div>
                    {!android&&next.get(r.id)&&<button className="rm-export" onClick={()=>download(r)}><Calendar size={14}/> Save to calendar</button>}
                    {r.enabled && (
                      <div className="rm-item-next">
                        <Clock size={9} /> Next: {nextFire(r)}
                      </div>
                    )}
                  </div>
                </div>
                <div className="rm-item-actions">
                  <Toggle label={r.title} on={!!r.enabled} onToggle={() => toggleReminder(r.id, r.enabled)} />
                  {confirmId===r.id?<><button className="rm-export" onClick={()=>removeReminder(r.id)}>Delete</button>
                    <button className="rm-export" onClick={()=>setConfirmId(null)}>Keep</button></>:<button aria-label={'Delete '+r.title} className="rm-delete-btn" onClick={() => removeReminder(r.id)}>
                    <Trash2 size={14} />
                  </button>}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  )
}
