import {habitDays,shift} from '../lib/digest'
import {ledgerDate} from '../lib/account'
import {getLang} from '../lib/i18n'
import {tr} from '../lib/i18n'
import { useState, useEffect, useCallback, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../lib/store'
import { api } from '../lib/supabase'
import { Plus, Flame, Check, Trash2, MessageCircle, X, Zap, Trophy, Calendar, Footprints, Droplets, ChevronRight } from 'lucide-react'

const STEPS_GOAL = 10000
const WATER_GOAL = 8

const PRESETS = [
  { icon: '💰', name: 'Track expenses' },
  { icon: '🏋️', name: 'Workout' },
  { icon: '📖', name: 'Read 30 mins' },
  { icon: '🧘', name: 'Meditate' },
  { icon: '💧', name: 'Drink 3L water' },
  { icon: '🥗', name: 'Eat healthy' },
  { icon: '📝', name: 'Journal' },
  { icon: '🚫', name: 'No junk food' },
  { icon: '⏰', name: 'Wake up early' },
  { icon: '🏃', name: 'Run 2km' },
  { icon: '🧮', name: 'Study 2 hours' },
  { icon: '😴', name: 'Sleep by 11 PM' },
  { icon: '📱', name: 'No social media 1h' },
  { icon: '🚶', name: 'Walk 5000 steps' },
]

const MILESTONES = [
  { days: 3,   emoji: '🎩', label: 'Hat-trick!',   msg: '3 days strong!' },
  { days: 7,   emoji: '⚔️', label: 'Week Warrior', msg: '7 days! Habit forming!' },
  { days: 14,  emoji: '💎', label: 'Fortnight',    msg: '14 days! Almost locked in!' },
  { days: 21,  emoji: '🏆', label: 'Habit Formed', msg: '21 days of showing up!' },
  { days: 30,  emoji: '👑', label: 'Legendary',    msg: '30 DAYS! Unstoppable!' },
  { days: 50,  emoji: '⚡', label: 'Titanium',     msg: '50 days of practice!' },
  { days: 100, emoji: '🌟', label: 'Century',      msg: '100 days! Hall of Fame!' },
]

// SVG ring for streak
function StreakRing({ pct, streak, icon, done }) {
  const r = 22, circ = 2 * Math.PI * r
  const filled = circ * (pct / 100)
  return (
    <div className="hb-ring-wrap">
      <svg width={56} height={56} viewBox="0 0 56 56">
        <circle cx={28} cy={28} r={r} fill="none" strokeWidth={4} stroke="var(--border)" />
        <circle
          cx={28} cy={28} r={r} fill="none" strokeWidth={4}
          stroke={done ? '#00E5B0' : '#7C6AF9'}
          strokeDasharray={`${filled} ${circ - filled}`}
          strokeLinecap="round"
          transform="rotate(-90 28 28)"
          style={{ transition: 'stroke-dasharray 0.6s ease' }}
        />
        <text x={28} y={28} textAnchor="middle" dominantBaseline="middle" fontSize={16} fill="white">
          {icon}
        </text>
      </svg>
      {streak > 0 && (
        <div className="hb-ring-streak">
          <Flame size={9} color="#FF9500" />
          <span>{streak}</span>
        </div>
      )}
    </div>
  )
}

export default function Habits() {
  const { phone } = useApp()
  const nav = useNavigate()
  const [habits, setHabits] = useState([])
  const [checkins, setCheckins] = useState({})
  const [loading, setLoading] = useState(true)
  const [showAdd, setShowAdd] = useState(false)
  const [custom, setCustom] = useState('')
  const [toast, setToast] = useState(null)
  const [celebration, setCelebration] = useState(null)
  const [tab, setTab] = useState('today') // 'today' | 'all'

  // Steps & water are daily vitals just like any other habit check-in, so they're
  // logged right here instead of forcing a trip to the separate Health page —
  // Health still owns the deeper metrics (sleep, calories, weight, mood, trends).
  const [vitals, setVitals] = useState({ steps: 0, water_glasses: 0 })

  const [history,setHistory]=useState([])
  const [failed,setFailed]=useState(false)
  const [today,setToday]=useState(()=>ledgerDate(new Date()))
  const requests=useRef(0)
  const loadData=useCallback(async()=>{
    const seq=++requests.current
    try{
      const [{habits,checkins},health]=await Promise.all([
        api.habitWindow(phone,shift(today,-6),today),api.getHealthLog(phone)
      ])
      if(seq!==requests.current)return
      const days=habitDays(checkins,habits,today)
      setHabits(habits.map(h=>({...h,current_streak:h.last_completed&&h.last_completed<shift(today,-1)?0:h.current_streak})))
      setHistory(days)
      setCheckins(Object.fromEntries(days[6].ids.map(id=>[id,true])))
      setVitals({steps:health?.steps||0,water_glasses:health?.water_glasses||0})
      setFailed(false)
    }catch{if(seq===requests.current)setFailed(true)}
    finally{if(seq===requests.current)setLoading(false)}
  },[phone,today])
  useEffect(()=>{
    if(phone)loadData()
    const tick=()=>setToday(ledgerDate(new Date()))
    const timer=setInterval(tick,30000)
    window.addEventListener('focus',tick)
    return ()=>{requests.current++;clearInterval(timer);window.removeEventListener('focus',tick)}
  },[loadData,phone])

  const showT = (msg, type = 'success') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 2800)
  }

  const addHabit = async (name, icon) => {
    if (!name.trim()) return
    if (habits.some(h => h.name.toLowerCase().trim() === name.toLowerCase().trim())) {
      showT('⚠️ Habit already exists!', 'warn'); return
    }
    const created = await api.addHabit(phone, name.trim(), icon)
    if (!created) {
      showT('❌ Could not save — check your connection and try again', 'warn')
      return
    }
    setCustom(''); setShowAdd(false)
    showT('🔥 Habit added! Start your streak today!')
    loadData()
  }

  const pending=useRef(false)
  const toggleCheckin = async (habitId) => {
    if(ledgerDate(new Date())!==today){setToday(ledgerDate(new Date()));return}
    if(pending.current)return
    pending.current=true
    const result = await api.checkinHabit(habitId, phone)
    pending.current=false
    if(!result){showT('Check-in unconfirmed. Refreshing your records.','warn');return loadData()}
    const habit = habits.find(h => h.id === habitId)
    if (result.checked) {
      const newStreak = result.streak
      setCheckins(prev => ({ ...prev, [habitId]: true }))
      const milestone = MILESTONES.find(m => m.days === newStreak)
      if (milestone) {
        setCelebration({ ...milestone, habitName: habit?.name, habitIcon: habit?.icon })
        setTimeout(() => setCelebration(null), 4500)
      } else {
        const msgs = [
          `${habit?.icon || '✅'} ${habit?.name} done! Keep the streak alive!`,
          `🔥 ${newStreak > 1 ? newStreak + ' days in a row!' : 'Day 1 — every streak starts here!'}`,
          `💪 ${habit?.name} checked! You're building something real.`,
          `⚡ Consistency is your superpower!`,
        ]
        showT(msgs[Math.floor(Math.random() * msgs.length)])
      }
    } else {
      setCheckins(prev => { const n = {...prev}; delete n[habitId]; return n })
      showT('Check-in removed', 'warn')
    }
    loadData()
  }

  const removeHabit = async (id) => {
    if (!confirm('Remove this habit? Your streak will be lost.')) return
    if(!await api.deleteHabit(id))return showT('Could not remove habit','warn')
    showT('Habit removed', 'warn')
    loadData()
  }

  const saveVital=async (field,delta)=>{
    if(pending.current)return
    pending.current=true
    try{
      const updated=await api.upsertHealthLog(phone,{[field]:Number(vitals[field]||0)+delta})
      if(!updated?.id)return showT('Save failed','warn')
      setVitals({steps:updated.steps||0,water_glasses:updated.water_glasses||0})
      showT(field==='steps'?'+1,000 steps':'+1 glass')
    }finally{pending.current=false}
  }
  const addWater=()=>saveVital('water_glasses',1)
  const addSteps=()=>saveVital('steps',1000)

  const doneCount = habits.filter(h=>checkins[h.id]).length
  const totalCount = habits.length
  const bestStreak = habits.reduce((s, h) => Math.max(s, h.longest_streak || 0), 0)
  const daysTracked=history.filter(day=>day.ids.length).length
  const progressPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0

  const getMotivation = () => {
    if (totalCount === 0) return null
    if (progressPct === 100) return { text: '🏆 Perfect day! All habits done!', color: '#00E5B0' }
    if (progressPct >= 75) return { text: '🔥 Almost there! A few more to go.', color: '#FF9500' }
    if (progressPct >= 50) return { text: '💪 Good progress! Keep it going.', color: '#FFB800' }
    if (progressPct > 0) return { text: '🌱 Good start! Every check-in counts.', color: '#7C6AF9' }
    return { text: '☀️ Fresh day! Tap a habit to check in.', color: 'var(--text2)' }
  }
  const motivation = getMotivation()

  const weekDays=history.map((d,i)=>({
    label:new Date(d.date+'T12:00:00Z').toLocaleDateString(getLang()+'-IN',{weekday:'narrow',timeZone:'Asia/Kolkata'}),
    date:d.date,isToday:i===6,count:i===6?doneCount:d.ids.length
  }))
  if(failed)return <div className="page" role="alert">Couldn’t load check-ins. <button className="btn-secondary" onClick={loadData}>Retry</button></div>

  return (
    <div className="page">
      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20 }}
            className={`hb-toast ${toast.type || 'success'}`}
          >
            {toast.msg}
          </motion.div>
        )}
      </AnimatePresence>



      {/* Celebration */}
      <AnimatePresence>
        {celebration && (
          <motion.div className="modal-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="hb-celebration" initial={{ scale: 0.7, y: 40 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.7, opacity: 0 }} transition={{ type: 'spring', damping: 14 }}>
              <div className="hb-celeb-emoji">{celebration.emoji}</div>
              <div className="hb-celeb-title">{celebration.label}</div>
              <div className="hb-celeb-habit">{celebration.habitIcon} {celebration.habitName}</div>
              <div className="hb-celeb-msg">{celebration.msg}</div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add Habit modal */}
      <AnimatePresence>
        {showAdd && (
          <motion.div className="modal-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={e => e.target === e.currentTarget && setShowAdd(false)}>
            <motion.div className="hb-add-modal" initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }}>
              <div className="hb-add-header">
                <span className="hb-add-title">{tr("Add Habit")}</span>
                <button className="modal-close" onClick={() => setShowAdd(false)}><X size={18}/></button>
              </div>

              <div className="hb-custom-row">
                <input
                  className="input-field"
                  placeholder="Custom habit name..."
                  value={custom}
                  onChange={e => setCustom(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && addHabit(custom, '✅')}
                  autoFocus
                />
                <button className="btn-primary hb-custom-add" onClick={() => addHabit(custom, '✅')}>{tr("Add")}</button>
              </div>

              <div className="hb-presets-label">Or pick a preset:</div>
              <div className="hb-presets-grid">
                {PRESETS.map((p, i) => (
                  <button key={i} className="hb-preset-btn" onClick={() => addHabit(p.name, p.icon)}>
                    <span>{p.icon}</span>
                    <span>{p.name}</span>
                  </button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {loading ? (
        <div>
          <div className="skeleton mb-16" style={{height:120, borderRadius:20}} />
          <div className="skeleton mb-16" style={{height:60, borderRadius:14}} />
          {[0,1,2,3].map(i => <div key={i} className="skeleton mb-10" style={{height:80, borderRadius:16}} />)}
        </div>
      ) : (
        <>
          {/* Hero — Progress ring + stats */}
          <motion.div initial={{opacity:0, y:12}} animate={{opacity:1, y:0}} className="hb-hero-card">
            <div className="hb-hero-left">
              {/* Big radial progress */}
              <div className="hb-progress-ring-wrap">
                <svg width={96} height={96} viewBox="0 0 96 96">
                  <circle cx={48} cy={48} r={40} fill="none" strokeWidth={7} stroke="rgba(255,255,255,0.12)" />
                  <circle
                    cx={48} cy={48} r={40} fill="none" strokeWidth={7}
                    stroke={progressPct === 100 ? '#00E5B0' : '#7C6AF9'}
                    strokeDasharray={`${2 * Math.PI * 40 * progressPct / 100} ${2 * Math.PI * 40}`}
                    strokeLinecap="round"
                    transform="rotate(-90 48 48)"
                    style={{ transition: 'stroke-dasharray 0.8s ease' }}
                  />
                </svg>
                <div className="hb-progress-inner">
                  <div className="hb-progress-num">{doneCount}/{totalCount}</div>
                  <div className="hb-progress-sub">done</div>
                </div>
              </div>
            </div>
            <div className="hb-hero-right">
              <div className="hb-hero-stat">
                <div className="hb-hero-stat-val" style={{color:'#FF9500'}}>{bestStreak}<span className="hb-hero-stat-unit">d</span></div>
                <div className="hb-hero-stat-label">{tr("Best Streak")}</div>
              </div>
              <div className="hb-hero-stat">
                <div className="hb-hero-stat-val" style={{color:'#7C6AF9'}}>{daysTracked}/7</div>
                <div className="hb-hero-stat-label">{getLang()==='ta'?'பதிவு நாட்கள்':'Active days'}</div>
              </div>
              <div className="hb-hero-stat">
                <div className="hb-hero-stat-val" style={{color:'#38bdf8'}}>{totalCount-doneCount}</div>
                <div className="hb-hero-stat-label">Remaining</div>
              </div>
            </div>
          </motion.div>

          {/* Daily vitals — steps & water live here since they're logged daily too */}
          <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.04}} className="hb-vitals-row">
            <button className="hb-vital-chip" onClick={addSteps}>
              <Footprints size={16} color="#FF7062" />
              <div className="hb-vital-body">
                <div className="hb-vital-val">{vitals.steps.toLocaleString('en-IN')}<span className="hb-vital-goal"> / {STEPS_GOAL.toLocaleString('en-IN')}</span></div>
                <div className="hb-vital-label">{tr("Steps")}</div>
              </div>
              <span className="hb-vital-add">+1k</span>
            </button>
            <button className="hb-vital-chip" onClick={addWater}>
              <Droplets size={16} color="#38bdf8" />
              <div className="hb-vital-body">
                <div className="hb-vital-val">{vitals.water_glasses}<span className="hb-vital-goal"> / {WATER_GOAL} glasses</span></div>
                <div className="hb-vital-label">{tr("Water")}</div>
              </div>
              <span className="hb-vital-add">+1</span>
            </button>
            <button className="hb-vital-more" onClick={() => nav('/health')} title="Sleep, calories, weight & mood">
              <ChevronRight size={16} />
            </button>
          </motion.div>

          {/* Week mini-calendar */}
          <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.08}} className="hb-week-row">
            {weekDays.map((d, i) => (
              <div key={d.date} title={d.date} className={`hb-week-day${d.isToday ? ' today' : ''}`}>
                <div className="hb-week-label">{d.label}</div>
                <small>{d.count}</small>
                <div className={`hb-week-dot ${d.count ? 'done' : 'empty'}`} />
              </div>
            ))}
          </motion.div>

          {/* Motivation bar */}
          {motivation && (
            <div className="hb-motivation" style={{ borderLeftColor: motivation.color }}>
              <span style={{ color: motivation.color }}>{motivation.text}</span>
              {progressPct > 0 && (
                <div className="hb-motivation-bar">
                  <div style={{ width: `${progressPct}%`, background: motivation.color }} />
                </div>
              )}
            </div>
          )}

          {/* Ask Viya shortcut */}
          <button className="hb-viya-bar" onClick={() => nav('/chat?q=done with workout')}>
            <MessageCircle size={15} color="#00E5B0" />
            <span>Tell Viya you're done → it marks automatically</span>
            <span className="hb-viya-arrow">→</span>
          </button>

          {/* Habits list */}
          <div className="section-head mb-12">
            <span className="title-m title-m-15">Today's Habits</span>
            <button className="btn-primary hb-add-trigger" onClick={() => setShowAdd(true)}>
              <Plus size={14} /> Add
            </button>
          </div>

          {habits.length === 0 ? (
            <motion.div initial={{opacity:0}} animate={{opacity:1}} className="hb-empty">
              <div className="hb-empty-icon">🌱</div>
              <div className="hb-empty-title">{tr("No habits yet")}</div>
              <div className="hb-empty-sub">Start small — even one habit changes everything.</div>
              <button className="btn-primary mt-16" onClick={() => setShowAdd(true)}>
                <Plus size={15}/> Add Your First Habit
              </button>
            </motion.div>
          ) : (
            <div className="hb-list">
              {habits.map((h, i) => {
                const done = !!checkins[h.id]
                const streak = h.current_streak || 0
                const longestStreak = h.longest_streak || 0
                const pct = longestStreak > 0 ? Math.min(Math.round((streak / longestStreak) * 100), 100) : (streak > 0 ? 100 : 0)

                return (
                  <motion.div
                    key={h.id}
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.04 }}
                    className={`hb-item ${done ? 'done' : ''}`}
                    onClick={() => toggleCheckin(h.id)}
                  >
                    {/* Ring + icon */}
                    <StreakRing pct={pct} streak={streak} icon={h.icon || '✅'} done={done} />

                    {/* Content */}
                    <div className="hb-item-body">
                      <div className="hb-item-name">{h.name}</div>
                      <div className="hb-item-meta">
                        {streak > 0 && <span className="hb-streak-pill"><Flame size={10} color="#FF9500" />{streak}d streak</span>}
                        {!done && <span className="hb-pending-pill">Pending</span>}
                        {done && <span className="hb-done-pill">✓ Done</span>}
                      </div>
                    </div>

                    {/* Check button */}
                    <button aria-pressed={done} aria-label={h.name} className={`hb-check-btn ${done ? 'checked' : ''}`} onClick={e => { e.stopPropagation(); toggleCheckin(h.id) }}>
                      {done ? <Check size={16} strokeWidth={3} /> : <Plus size={16} />}
                    </button>

                    {/* Actions */}
                    <div className="hb-item-actions" onClick={e => e.stopPropagation()}>
                      <button className="hb-action-btn delete" onClick={() => removeHabit(h.id)} title="Remove habit">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </motion.div>
                )
              })}
            </div>
          )}

          {/* Milestone guide */}
          {habits.length > 0 && (
            <div className="hb-milestones">
              <div className="hb-milestones-title"><Trophy size={14} color="#FFB800" /> Milestones</div>
              <div className="hb-milestones-row">
                {MILESTONES.map((m, i) => {
                  const reached = bestStreak >= m.days
                  return (
                    <div key={i} className={`hb-milestone ${reached ? 'reached' : ''}`}>
                      <div className="hb-milestone-emoji">{m.emoji}</div>
                      <div className="hb-milestone-days">{m.days}d</div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          <div className="spacer-20" />
        </>
      )}
    </div>
  )
}
