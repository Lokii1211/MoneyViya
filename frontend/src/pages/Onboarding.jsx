import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../lib/store'
import { api } from '../lib/supabase'
import { motion, AnimatePresence } from 'framer-motion'
import { Sparkles, ChevronRight, ChevronLeft, Check } from 'lucide-react'

const GOALS = [
  { id: 'emergency', emoji: '🛡️', label: 'Save Emergency Fund' },
  { id: 'home', emoji: '🏠', label: 'Buy Home' },
  { id: 'car', emoji: '🚗', label: 'Buy Car' },
  { id: 'wedding', emoji: '💍', label: 'Wedding' },
  { id: 'travel', emoji: '✈️', label: 'Travel' },
  { id: 'business', emoji: '🏪', label: 'Start Business' },
  { id: 'education', emoji: '🎓', label: 'Education' },
  { id: 'retirement', emoji: '🌴', label: 'Retirement' },
]

const STEPS = ['Welcome', 'Name & Age', 'Income', 'Goals', 'Complete']

const stepVariants = {
  enter: { opacity: 0, x: 60 },
  center: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: -60 },
}

export default function Onboarding() {
  const { phone, user, setUser } = useApp()
  const nav = useNavigate()
  const [step, setStep] = useState(0)
  const [form, setForm] = useState({
    // Registration already asked for a name — don't make people retype it.
    name: user?.name && user.name !== 'User' ? user.name : '',
    age: user?.age || '',
    income: user?.monthly_income || '',
    goals: [],
    customGoals: [], // [{ label, emoji, target }]
  })
  const [failure, setFailure] = useState('')
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState({})
  const [customGoalInput, setCustomGoalInput] = useState('')

  function set(key, val) {
    setForm(f => ({ ...f, [key]: val }))
    setErrors(e => ({ ...e, [key]: undefined }))
  }

  function toggleGoal(id) {
    setForm(f => ({
      ...f,
      goals: f.goals.includes(id)
        ? f.goals.filter(g => g !== id)
        : [...f.goals, id],
    }))
  }

  function addCustomGoal() {
    const label = customGoalInput.trim()
    if (!label) return
    if (form.customGoals.some(g => g.label.toLowerCase() === label.toLowerCase())) {
      setCustomGoalInput('')
      return
    }
    setForm(f => ({ ...f, customGoals: [...f.customGoals, { label, emoji: '🎯', target: 100000 }] }))
    setCustomGoalInput('')
    setErrors(e => ({ ...e, goals: undefined }))
  }

  function removeCustomGoal(label) {
    setForm(f => ({ ...f, customGoals: f.customGoals.filter(g => g.label !== label) }))
  }

  function validate() {
    const errs = {}
    if (step === 1) {
      if (!form.name.trim()) errs.name = 'Name is required'
      if (form.age && (Number(form.age) < 10 || Number(form.age) > 120)) errs.age = 'Enter a valid age'
    }
    if (step === 2) {
      if (form.income && Number(form.income) < 0) errs.income = 'Enter a valid income'
    }

    setErrors(errs)
    return Object.keys(errs).length === 0
  }

  function next() {
    if (step === 0) {
      setStep(1)
      return
    }
    if (!validate()) return
    if (step < STEPS.length - 1) setStep(step + 1)
  }

  function prev() {
    if (step > 0) setStep(step - 1)
  }

  async function startToday() {
    if (saving) return
    setSaving(true)
    setFailure('')
    try {
      const saved = await api.updateUser(phone, {onboarding_complete:true})
      if (!saved) throw new Error()
      setUser(saved)
      nav('/expenses?add=1', {replace:true})
    } catch {
      setFailure('Could not start. Please check your connection and retry.')
      setSaving(false)
    }
  }

  async function finish() {
    if (saving || !validate()) return
    setSaving(true)
    try {
      const saved = await api.updateUser(phone, {
        name: form.name.trim() || 'User',
        ...(form.age ? {age: Number(form.age)} : {}),
        ...(form.income ? {monthly_income: Number(form.income)} : {}),
        onboarding_complete: true,
      })

      if (!saved) throw new Error()
      setUser(saved)
      const existing = new Set((await api.getGoals(phone)).map(g => g.name))
      // Create goal entries — each with a real, distinct default due date
      // based on how far out that kind of goal realistically is, not left blank
      const targets = {
        emergency: 100000,
        home: 2000000,
        car: 500000,
        wedding: 1000000,
        travel: 100000,
        business: 500000,
        education: 300000,
        retirement: 5000000,
      }
      const monthsOut = {
        emergency: 6, home: 60, car: 24, wedding: 18,
        travel: 8, business: 36, education: 24, retirement: 240,
      }
      const deadlineIn = (months) => {
        const d = new Date()
        d.setMonth(d.getMonth() + months)
        return d.toISOString().split('T')[0]
      }
      for (const goalId of form.goals) {
        const g = GOALS.find(x => x.id === goalId)
        if (g && !existing.has(g.label)) {
          if (!await api.addGoal(phone, g.label, g.emoji, targets[goalId] || 100000, deadlineIn(monthsOut[goalId] || 12))) throw new Error()
        }
      }
      for (const cg of form.customGoals) {
        if (!existing.has(cg.label) && !await api.addGoal(phone, cg.label, cg.emoji, cg.target, deadlineIn(12))) throw new Error()
      }
    } catch (e) {
      setFailure('Setup could not finish. Check your connection and retry.')
      setSaving(false)
      return
    }
    setSaving(false)
    nav('/expenses?add=1', { replace: true })
  }

  const progress = ((step + 1) / STEPS.length) * 100
  const lastStep = STEPS.length - 1

  return (
    <div className="onboarding">
      {/* Progress bar */}
      <div className="ob-progress">
        <div className="ob-bar" style={{ width: progress + '%' }} />
      </div>

      <AnimatePresence mode="wait">
        {/* Step 0: Welcome */}
        {step === 0 && (
          <motion.div
            key="welcome"
            className="ob-card"
            variants={stepVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          >
            <img src="/logo-192.png?v=510" width="76" height="76" style={{borderRadius:21,marginBottom:20}} alt="Viya"/>
            <h2>Start with one purchase</h2>
            <p className="ob-sub">Enter what you spent today. You can set a daily limit or savings goal later.</p>
            <button className="btn-primary" style={{marginTop:20,width:'100%'}} onClick={startToday} disabled={saving}>{saving?'Opening…':'Log my first expense'}</button>
            <button className="btn-secondary" style={{marginTop:12,width:'100%'}} disabled={saving} onClick={next}>Set up my goals first</button>
            {failure && <p role="alert">{failure}</p>}
          </motion.div>
        )}

        {/* Step 1: Name & Age */}
        {step === 1 && (
          <motion.div
            key="name-age"
            className="ob-card"
            variants={stepVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          >
            <h2>About You</h2>
            <p className="ob-sub">Tell us your name and age to personalize your experience</p>

            <input
              type="text"
              className="form-input ob-input"
              placeholder="Your name"
              value={form.name}
              onChange={e => set('name', e.target.value)}
              autoFocus
            />
            {errors.name && <p className="ob-error">{errors.name}</p>}

            <input
              type="number"
              className="form-input ob-input"
              placeholder="Your age"
              value={form.age}
              onChange={e => set('age', e.target.value)}
              min="10"
              max="120"
            />
            {errors.age && <p className="ob-error">{errors.age}</p>}
          </motion.div>
        )}

        {/* Step 2: Income */}
        {step === 2 && (
          <motion.div
            key="income"
            className="ob-card"
            variants={stepVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          >
            <h2>Monthly Income</h2>
            <p className="ob-sub">Your approximate monthly earnings help Viya plan better</p>

            <div className="ob-amount-wrap">
              <span className="ob-currency">₹</span>
              <input
                type="number"
                className="form-input ob-amount"
                placeholder="25000"
                value={form.income}
                onChange={e => set('income', e.target.value)}
                autoFocus
              />
            </div>
            {errors.income && <p className="ob-error">{errors.income}</p>}

            {Number(form.income) > 0 && (
              <div className="ob-insight">
                <Sparkles size={14} />
                50-30-20 split: <strong>₹{Math.round(Number(form.income) * 0.5).toLocaleString('en-IN')}</strong> needs,{' '}
                <strong>₹{Math.round(Number(form.income) * 0.3).toLocaleString('en-IN')}</strong> wants,{' '}
                <strong>₹{Math.round(Number(form.income) * 0.2).toLocaleString('en-IN')}</strong> savings
              </div>
            )}
          </motion.div>
        )}

        {/* Step 3: Goals */}
        {step === 3 && (
          <motion.div
            key="goals"
            className="ob-card"
            variants={stepVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          >
            <h2>Your Goals</h2>
            <p className="ob-sub">What do you want to achieve? Select all that apply.</p>

            <div className="ob-grid">
              {GOALS.map(g => (
                <button
                  key={g.id}
                  className={'ob-goal' + (form.goals.includes(g.id) ? ' active' : '')}
                  onClick={() => toggleGoal(g.id)}
                >
                  <span>{g.emoji}</span>
                  <span>{g.label}</span>
                </button>
              ))}
              {form.customGoals.map(cg => (
                <button
                  key={cg.label}
                  className="ob-goal active"
                  onClick={() => removeCustomGoal(cg.label)}
                >
                  <span>{cg.emoji}</span>
                  <span>{cg.label}</span>
                </button>
              ))}
            </div>

            <div className="ob-custom-goal-row">
              <input
                type="text"
                className="input-field"
                placeholder="Add your own goal (e.g. New laptop)"
                value={customGoalInput}
                onChange={e => setCustomGoalInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCustomGoal() } }}
              />
              <button type="button" className="ob-custom-goal-add" onClick={addCustomGoal} disabled={!customGoalInput.trim()}>
                Add
              </button>
            </div>

            {errors.goals && <p className="ob-error">{errors.goals}</p>}
          </motion.div>
        )}

        {/* Step 4: Complete */}
        {step === lastStep && (
          <motion.div
            key="complete"
            className="ob-card ob-success"
            variants={stepVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="ob-check">
              <Check size={40} />
            </div>
            <h2>You're All Set!</h2>
            <p className="ob-sub">Viya is ready to help you manage your life and wealth.</p>

            <div className="ob-summary">
              <div className="ob-sum-row">
                <span>Name</span>
                <span>{form.name || 'User'}</span>
              </div>
              <div className="ob-sum-row">
                <span>Age</span>
                <span>{form.age || '-'}</span>
              </div>
              <div className="ob-sum-row">
                <span>Income</span>
                <span>{'₹'}{Number(form.income || 0).toLocaleString('en-IN')}/mo</span>
              </div>
              <div className="ob-sum-row">
                <span>Goals</span>
                <span>
                  {[
                    ...form.goals.map(id => GOALS.find(g => g.id === id)?.label).filter(Boolean),
                    ...form.customGoals.map(g => g.label),
                  ].join(', ') || '-'}
                </span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Navigation */}
      <div className="ob-nav">
        {step > 0 && step < lastStep && (
          <button className="btn-secondary ob-back" onClick={prev}>
            <ChevronLeft size={18} /> Back
          </button>
        )}
        {step > 0 && step < lastStep && (
          <>{failure && <span role="alert">{failure}</span>}<button style={{fontSize:13,background:'none',border:0,color:'var(--text)'}} disabled={saving} onClick={startToday}>Skip setup</button>
          <button className="btn-primary ob-next" onClick={next}>
            Continue <ChevronRight size={18} />
          </button></>
        )}
        {step === lastStep && (
          <button className="btn-primary ob-next" aria-label={failure || undefined} onClick={finish} disabled={saving}>
            <Sparkles size={18} /> {saving ? 'Setting up...' : failure || 'Start Using Viya'}
          </button>
        )}
      </div>
    </div>
  )
}
