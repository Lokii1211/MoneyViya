import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../lib/store'
import { api } from '../lib/supabase'
import { Phone, Lock, Sparkles, MessageCircle, ArrowRight, Shield, Eye, EyeOff, User } from 'lucide-react'

export default function Auth() {
  const [phone, setPhone] = useState('')
  const [pass, setPass] = useState('')
  const [pass2, setPass2] = useState('')
  const [name, setName] = useState('')
  const [tab, setTab] = useState(() => new URLSearchParams(location.search).get('mode') === 'register' ? 'register' : 'login')
  const [err, setErr] = useState('')
  const [loading, setLoading] = useState(false)
  const [showPass, setShowPass] = useState(false)
  const [showPass2, setShowPass2] = useState(false)
  const { login } = useApp()
  const nav = useNavigate()
  const params=new URLSearchParams(location.search)
  const next=params.get('next')
  const via=params.get('utm_source')
  const source=next==='challenge' ? (via==='friend'?'friend_challenge':'challenge') :
    next==='beta'?'android_beta':['calculator','home','tamil_demo','student_demo','github'].includes(via)?via:'direct'
  const destination = next==='challenge' ? '/challenges' : next==='beta' ? '/android-beta' : next==='delete' ? '/delete-account' : ''

  // PASSWORD LOGIN
  async function handleLogin(e) {
    e.preventDefault(); setErr(''); setLoading(true)
    try {
      const d = await api.login(phone, pass)
      if (d.success) {
        login(phone, d.token, d.user)
        if (destination) return nav(destination,{replace:true})
        nav('/', {replace:true})
      }
      else setErr(d.message || 'Login failed')
    } catch { setErr('Network error') }
    setLoading(false)
  }

  async function handleRegister(e) {
    e.preventDefault(); setErr('')
    if (phone.length < 10) { setErr('Enter valid 10-digit number'); return }
    if (pass.length < 8) { setErr('Password must be at least 8 characters'); return }
    if (pass !== pass2) { setErr('Passwords do not match'); return }
    setLoading(true)
    try {
      const d = await api.register(phone, pass, name || 'User', source)
      if (d.success) {
        login(phone, d.token, d.user)
        if (destination) return nav(destination,{replace:true})
        nav('/onboarding')
      }
      else setErr(d.message)
    } catch { setErr('Network error') }
    setLoading(false)
  }

  return (
    <div className="auth-screen">
      <div className="auth-box">
        <img src="/logo-192.png?v=510" alt="Viya" className="auth-logo-img" />
        <h1 className="auth-title">Viya</h1>
        <p className="auth-sub">Daily spending, goals and reminders</p>

          <>
            <div className="auth-tabs">
              <button className={'auth-tab'+(tab==='login'?' active':'')} onClick={() => setTab('login')}>Sign In</button>
              <button className={'auth-tab'+(tab==='register'?' active':'')} onClick={() => setTab('register')}>Register</button>
            </div>
            <form onSubmit={tab === 'login' ? handleLogin : handleRegister} className="auth-form">
              {tab === 'register' && (
                <div className="input-wrap"><User size={16}/><input type="text" placeholder="Your name" value={name} onChange={e => setName(e.target.value)} required/></div>
              )}
              <div className="input-wrap"><Phone size={16}/><input type="tel" placeholder="Phone number" value={phone} onChange={e => setPhone(e.target.value.replace(/\D/g,'').replace(/^91(?=\d{10}$)/,'').slice(0,10))} required autoComplete="tel"/></div>
              <div className="input-wrap">
                <Lock size={16}/>
                <input type={showPass ? 'text' : 'password'} placeholder="Password" value={pass} onChange={e => setPass(e.target.value)} required minLength={tab === 'register' ? 8 : 1}/>
                <button type="button" aria-label={showPass ? 'Hide password' : 'Show password'} onClick={() => setShowPass(!showPass)} style={{background:'none', border:'none', cursor:'pointer', padding:4, color:'var(--text3)'}}>
                  {showPass ? <EyeOff size={16}/> : <Eye size={16}/>}
                </button>
              </div>
              {tab === 'register' && (
                <div className="input-wrap">
                  <Lock size={16}/>
                  <input type={showPass2 ? 'text' : 'password'} placeholder="Confirm password" value={pass2} onChange={e => setPass2(e.target.value)} required/>
                  <button type="button" aria-label={showPass2 ? 'Hide confirmation' : 'Show confirmation'} onClick={() => setShowPass2(!showPass2)} style={{background:'none', border:'none', cursor:'pointer', padding:4, color:'var(--text3)'}}>
                    {showPass2 ? <EyeOff size={16}/> : <Eye size={16}/>}
                  </button>
                </div>
              )}
              {err && <p role="alert" className="auth-err">{err}</p>}
              <button type="submit" className="btn-primary full" disabled={loading}>
                {loading ? 'Please wait...' : tab === 'login' ? 'Sign In' : 'Create free account'}
              </button>
              {tab === 'register' && (
                <p style={{fontSize:11, color:'var(--text4)', marginTop:8, textAlign:'center', lineHeight:1.5}}>
                  Use at least 8 characters. You can skip setup and log your first purchase immediately.
                </p>
              )}
            </form>
          </>
      </div>
    </div>
  )
}
