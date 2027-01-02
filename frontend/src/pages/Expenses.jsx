import {possibleDuplicate} from '../lib/renewals'
import './MoneyEntry.css'
import {photoJPEG} from '../lib/photo'
import {tr,getLang} from '../lib/i18n'
import { viyaFetch } from '../lib/platform'
import { sessionHeaders, totals, validAmount, ledgerCSV, ledgerDate, ledgerMonth, ledgerLabel } from '../lib/account'
import { useState, useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useApp } from '../lib/store'
import { api } from '../lib/supabase'
import { formatINR, getCategoryIcon } from '../lib/utils'
import { useToast } from '../components/Toast'
import { Plus, TrendingDown, TrendingUp, Trash2, Camera, X, Check, ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react'

const CATEGORIES = ['🍔 Food', '🚗 Transport', '🛍️ Shopping', '📱 Bills', '💊 Health', '🎬 Entertainment', '📚 Education', '💳 Other']
const INCOME_CATS = ['💼 Salary', '🏦 Investment', '💸 Freelance', '🎁 Gift', '📱 Cashback', '💳 Other']
const QUICK_AMOUNTS = [50, 100, 200, 500, 1000, 2000]

const CAT_MAP = { Food: '🍔 Food', Transport: '🚗 Transport', Shopping: '🛍️ Shopping', Rent: '📱 Bills', Bills: '📱 Bills', Health: '💊 Health', Entertainment: '🎬 Entertainment', Recharge: '📱 Bills', Education: '📚 Education', Work: '💳 Other', Salary: '💼 Salary', Investment: '🏦 Investment', Other: '💳 Other' }

// Category strings come in two shapes depending on where they were logged:
// "🍔 Food" (manual add / OCR / SMS import, built from CAT_MAP above) or
// plain "Food" (chat/WhatsApp — the AI logs a bare category name, no emoji
// prefix). Splitting on a space and assuming the first token is always an
// emoji only holds for the first shape — for the second, the whole word
// rendered as the "icon", overflowing its circle. Detect which shape it is
// instead of assuming one.
function txnIcon(t) {
  const first = t.category?.split(' ')[0] || ''
  const looksLikeEmoji = first && /\p{Extended_Pictographic}/u.test(first) && first.length <= 4
  if (looksLikeEmoji) return first
  return getCategoryIcon(t.category) || (t.type === 'income' ? '💰' : '🛒')
}
function txnName(t) {
  if (t.description) return t.description
  const first = t.category?.split(' ')[0] || ''
  const looksLikeEmoji = first && /\p{Extended_Pictographic}/u.test(first) && first.length <= 4
  return looksLikeEmoji ? t.category.split(' ').slice(1).join(' ') : (t.category || '')
}

export default function Expenses() {
  const { phone, user } = useApp()
  const nav = useNavigate()
  const route = useLocation()
  const repeat = route.state?.repeat
  const toast = useToast()
  const [txns, setTxns] = useState([])
  const [loading, setLoading] = useState(true)
  const [showAdd, setShowAdd] = useState(() => new URLSearchParams(location.search).has('add'))
  useEffect(() => {
    if (new URLSearchParams(route.search).has('add')) setShowAdd(true)
  }, [route.key,route.search])
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const lock = useRef(false)
  const [offset, setOffset] = useState(0)
  const [day,setDay]=useState(()=>ledgerDate(new Date()))
  useEffect(()=>{
    const tick=()=>setDay(ledgerDate(new Date()))
    const timer=setInterval(tick,30000)
    window.addEventListener('focus',tick)
    return ()=>{clearInterval(timer);window.removeEventListener('focus',tick)}
  },[])
  const period = offset === 0 ? new Date() : ledgerMonth(offset)
  const monthLabel = period.toLocaleDateString('en-IN', {month:'short', year:'numeric', timeZone:'Asia/Kolkata'})
  const requestId = useRef(0)
  const exportCSV = () => {
    const file = new Blob(['\uFEFF', ledgerCSV(txns)], {type: 'text/csv;charset=utf-8'})
    const link = document.createElement('a')
    link.href = URL.createObjectURL(file)
    link.download = 'Viya-' + ledgerDate(period).slice(0, 7) + '.csv'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  const [showOCR, setShowOCR] = useState(false)
  const [type, setType] = useState('expense')
  const [amount, setAmount] = useState(() => validAmount(repeat?.amount) ? String(repeat.amount) : '')
  const [category, setCategory] = useState(() => {
    if (!repeat) return '🍔 Food'
    const raw = String(repeat.category || '').trim()
    return CATEGORIES.find(c=>c===raw || c.toLowerCase().endsWith(' '+raw.toLowerCase())) ||
      (Object.hasOwn(CAT_MAP,raw) ? CAT_MAP[raw] : '💳 Other')
  })
  const [note, setNote] = useState('')
  const [ocrLoading, setOcrLoading] = useState(false)
  const [origin, setOrigin] = useState('')
  const fileRef = useRef(null)
  const [showSMS, setShowSMS] = useState(false)
  const [smsText, setSmsText] = useState('')
  const ta=getLang()==='ta'
  const [subscriptions, setSubscriptions] = useState([])

  const load = async () => {
    const seq = ++requestId.current
    setLoading(true)
    setFailed(false)
    let t
    try { t = await api.monthTransactions(phone, period) }
    catch { if (seq === requestId.current) { setFailed(true); setLoading(false) }; return }
    if (seq !== requestId.current) return
    setTxns(t)
    setSubscriptions([])
    if (t && t.length > 10) {
      const cats = Object.create(null)
      ;(t || []).filter(x => x.type === 'expense').forEach(x => {
        const k = (x.category || 'Other').replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u, '')
        if (!cats[k]) cats[k] = { name: k, icon: txnIcon(x), count: 0, total: 0 }
        cats[k].count++; cats[k].total += Number(x.amount)
      })
      setSubscriptions(Object.values(cats).filter(c => c.count >= 3).sort((a,b) => b.total - a.total).slice(0, 5))
    }
    setLoading(false)
  }
  useEffect(() => { if (phone) load(); return () => { requestId.current++ } }, [phone, offset, day])

  const pending = useRef(new Map())
  async function saveEntry(kind, value, group, memo) {
    const key = JSON.stringify([kind, Number(value), group, memo])
    if (!pending.current.has(key)) pending.current.set(key, crypto.randomUUID())
    const save = kind === 'expense' ? api.addExpense : api.addIncome
    const row = await save(phone, Number(value), group, memo, pending.current.get(key))
    if (row) pending.current.delete(key)
    return row
  }

  function discardDraft(){
    if(showAdd&&(amount||note)&&!window.confirm(ta?'பதிவை நீக்கவா?':'Discard this unsaved draft?'))return false
    setAmount('');setNote('');setOrigin('');setCategory(CATEGORIES[0]);setType('expense');setShowAdd(false)
    return true
  }
  function reviewDraft(source,income,value,group,memo){
    setOrigin(source)
    setType(income?'income':'expense')
    setAmount(String(value))
    const options=income?INCOME_CATS:CATEGORIES
    setCategory(options.includes(group)?group:options.at(-1))
    setNote(String(memo||'').trim().slice(0,160))
    setShowSMS(false);setSmsText('');setShowOCR(false);setShowAdd(true)
  }
  const submit = async () => {
    if (lock.current || !validAmount(amount)) return
    const match=possibleDuplicate(txns,type,amount,category,note,ledgerDate(new Date()))
    if(match&&!window.confirm((ta?'இதே தொகை இன்று பதிவாகியுள்ளது. மீண்டும் சேர்க்கவா?':'Possible duplicate today. Add another entry?')+'\n'+formatINR(match.amount)+' · '+txnName(match)))return
    lock.current = true
    setSaving(true)
    try {
    const ok = await saveEntry(type, amount, category, note)
    if (!ok) { toast.show('Could not save — check your connection and try again', 'error'); return }
    setAmount(''); setNote(''); setOrigin(''); setShowAdd(false)
    nav('/expenses', {replace:true, state:null})
    toast.show(type === 'expense' ? 'Expense added!' : 'Income recorded!', 'success'); await load()
    } finally { lock.current = false; setSaving(false) }
  }

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0]; if (!file) return
    setOcrLoading(true); setShowOCR(true)
    try {
      e.target.value=''
      const base64=await photoJPEG(file)
      const controller=new AbortController()
      const timer=setTimeout(()=>controller.abort(),25000)
      try{
        const resp=await viyaFetch('/api/chat?action=ocr_bill',{method:'POST',headers:sessionHeaders(),signal:controller.signal,body:JSON.stringify({image:base64,phone})})
        const parsed=await resp.json()
        if(!resp.ok||parsed.error||!validAmount(parsed.amount))throw Error()
        reviewDraft('Receipt',parsed.type==='income',parsed.amount,CAT_MAP[parsed.category],parsed.merchant||parsed.description)
      }finally{clearTimeout(timer)}
    }catch{toast.show('Could not read the receipt. Try a clearer photo or add manually.','error')}
    finally{setShowOCR(false);setOcrLoading(false)}
  }

  const removeTxn = async (id) => {
    if (!window.confirm('Delete this transaction? This cannot be undone.')) return
    const ok = await api.deleteTransaction(id)
    if (!ok) { toast.show('Could not delete — check your connection and try again', 'error'); return }
    toast.show('Deleted', 'info'); load()
  }

  const parseBankSMS = (text) => {
    if (/\b(?:otp|failed|declined|unsuccessful|pending|due|limit increase)\b/i.test(text)) return null
    if (!/\b(?:debited|spent|withdrawn|charged|paid|credited|received|deposited|refunded)\b/i.test(text)) return null
    const patterns = [/(?:INR|Rs\.?|₹)\s*([\d,]+\.?\d*)\s*(?:debited|spent|withdrawn)/i, /(?:Rs\.?|₹|INR)\s*([\d,]+\.?\d*)\s*(?:has been|was)?\s*(?:debited|charged|spent)/i, /(?:debited|charged|spent|withdrawn).*?(?:Rs\.?|₹|INR)\s*([\d,]+\.?\d*)/i, /(?:Rs\.?|₹|INR)\s*([\d,]+\.?\d*)/i]
    let amt = 0
    for (const p of patterns) { const m = text.match(p); if (m) { amt = parseFloat(m[1].replace(/,/g, '')); break } }
    if (!amt) return null
    const l = text.toLowerCase()
    let cat = '💳 Other'
    if (/swiggy|zomato|food|restaurant|lunch|dinner/i.test(l)) cat = '🍔 Food'
    else if (/uber|ola|rapido|cab|petrol|metro/i.test(l)) cat = '🚗 Transport'
    else if (/amazon|flipkart|myntra|shop|mall/i.test(l)) cat = '🛍️ Shopping'
    else if (/rent|house|emi|electricity|water|gas|bill/i.test(l)) cat = '📱 Bills'
    else if (/hospital|pharmacy|doctor/i.test(l)) cat = '💊 Health'
    else if (/netflix|hotstar|movie|spotify/i.test(l)) cat = '🎬 Entertainment'
    else if (/recharge|jio|airtel|bsnl/i.test(l)) cat = '📱 Bills'
    else if (/college|school|course|udemy/i.test(l)) cat = '📚 Education'
    const mm = text.match(/(?:at|to|towards|for|@)\s+([A-Za-z][A-Za-z\s]+)/i)
    return { amount: amt, category: cat, merchant: mm ? mm[1].trim().split(/\s+/).slice(0,3).join(' ') : '', isIncome: /\b(?:credited|received|deposited|refunded)\b/i.test(l) }
  }

  function handleSMSParse(){
    const r=parseBankSMS(smsText)
    if(!r||!validAmount(r.amount))return toast.show('Check the amount and transaction status.','error')
    reviewDraft('SMS',r.isIncome,r.amount,r.category,r.merchant)
  }

  const { expense: totalExp, income: totalInc, todaySpent: todayExp } = totals(txns, period)
  const dailyBudget = validAmount(user?.daily_budget)?Number(user.daily_budget):null
  const moneyLeft = Math.round((dailyBudget - todayExp) * 100) / 100
  const animatedMoneyLeft = moneyLeft.toLocaleString('en-IN')
  const animatedExpense = totalExp.toLocaleString('en-IN')
  const animatedIncome = totalInc.toLocaleString('en-IN')

  const formatDate = (d) => {
    const today = new Date()
    if (ledgerDate(d) === ledgerDate(today)) return 'Today'
    const y = new Date(today); y.setDate(y.getDate() - 1)
    if (ledgerDate(d) === ledgerDate(y)) return 'Yesterday'
    return ledgerLabel(d)
  }

  return (
    <div className="page money-entry">
      <input type="file" ref={fileRef} accept="image/*" capture="environment" className="sr-hidden" onChange={handleImageUpload} />

      <div className="page-header">
        <div className="header-left">
          <button className="back-btn" onClick={() => nav(-1)}><ArrowLeft size={20}/></button>
          <h2 style={{ fontSize: 22, fontWeight: 800 }}>{tr("Money")}</h2>
        </div>
        {offset===0&&!showAdd&&!showOCR&&!showSMS&&<button className="btn-primary btn-sm-primary" onClick={()=>setShowAdd(true)}><Plus size={16}/> {tr("Add")}</button>}
      </div>
      {offset===0&&!showAdd&&!showSMS&&!showOCR&&<div className="entry-tools">
        <button onClick={()=>fileRef.current?.click()}><Camera size={16}/>{ta?'ரசீது':'Scan'}</button>
        <button onClick={()=>setShowSMS(true)}>SMS</button>
        <button onClick={()=>nav('/subscriptions')}>{ta?'சந்தாக்கள்':'Renewals'} ↗</button>
      </div>}
      <div className="flex items-center" style={{justifyContent:'space-between', marginBottom:12}}>
        <button className="btn-secondary btn-sm" aria-label="Previous month" disabled={saving || ocrLoading || showAdd || showSMS} onClick={() => {setOffset(o=>o-1);setShowSMS(false);setShowOCR(false);setShowAdd(false)}}><ChevronLeft size={18}/></button>
        <strong aria-live="polite">{monthLabel} · IST</strong>
        <button className="btn-secondary btn-sm" aria-label="Next month" disabled={offset===0} onClick={() => setOffset(o=>Math.min(0,o+1))}><ChevronRight size={18}/></button>
      </div>

      {failed ? <div role="alert" className="card">Couldn’t load this month. <button className="btn-secondary" onClick={load}>Retry</button></div> : loading ? (
        <div>
          <div className="skeleton mb-16" style={{ height: 120, borderRadius: 18 }} />
          <div className="stat-grid">
            <div className="skeleton" style={{ height: 80, borderRadius: 12 }} />
            <div className="skeleton" style={{ height: 80, borderRadius: 12 }} />
          </div>
          {[0,1,2].map(i => <div key={i} className="skeleton mb-8" style={{ height: 64, borderRadius: 12 }} />)}
        </div>
      ) : (
        <>
          <div className="flex items-center" style={{justifyContent:'space-between', marginBottom:12}}>
            <strong>{txns.length} {txns.length === 1 ? 'entry' : 'entries'}</strong>
            <button className="btn-secondary btn-sm" disabled={!txns.length} onClick={exportCSV}>Export CSV</button>
          </div>
          {offset===0&&dailyBudget===null&&<button className="btn-secondary mb-16" onClick={()=>nav('/budget')}>{tr('Spent')} {formatINR(todayExp)} · {tr('Daily Budget')} →</button>}
          {offset === 0 && dailyBudget!==null && <div className="money-left-card">
            <div className="section-label">{tr("MONEY LEFT TODAY")}</div>
            <div className="stat-value num-42" style={{ color: moneyLeft >= 0 ? 'var(--primary)' : 'var(--expense)' }}>₹{animatedMoneyLeft}</div>
            {moneyLeft < 0 && <div className="text-error body-s" style={{ fontWeight: 700, marginTop: 4 }}>⚠️ Over budget by ₹{Math.abs(moneyLeft)}</div>}
            <div className="body-s text-secondary mt-2">Daily budget: ₹{dailyBudget} · Spent: ₹{todayExp}</div>
          </div>}

          <div className="stat-grid">
            <div className="stat-card">
              <div className="flex items-center gap-2 mb-2"><TrendingUp size={14} color="var(--primary)" /><span className="stat-label">{tr("INCOME")}</span></div>
              <div className="stat-value text-success">₹{animatedIncome}</div>
            </div>
            <div className="stat-card">
              <div className="flex items-center gap-2 mb-2"><TrendingDown size={14} color="var(--cosmos-400)" /><span className="stat-label">{tr("SPENT")}</span></div>
              <div className="stat-value" style={{ color: 'var(--cosmos-400)' }}>₹{animatedExpense}</div>
            </div>
          </div>

          {offset === 0 && !showAdd && !showSMS && !showOCR && <div className="home-section">
            <div className="section-label mb-2">⚡ QUICK ADD EXPENSE</div>
            <div className="pill-bar">
              {QUICK_AMOUNTS.map(a => <button key={a} className="pill-btn" onClick={() => { setType('expense'); setCategory(CATEGORIES[0]); setAmount(String(a)); setShowAdd(true) }}>₹{a}</button>)}
            </div>
          </div>}

          {showOCR&&<div role="status" className="card">{ta?'ரசீதைப் படிக்கிறோம்…':'Reading receipt…'}</div>}
          {showSMS&&<div className="entry-form mb-16">
            <label>{ta?'வங்கி குறுஞ்செய்தி':'Paste bank SMS'}
              <textarea className="form-input" maxLength={2000} placeholder="INR 450 debited to SWIGGY" value={smsText} onChange={e=>setSmsText(e.target.value)}/>
            </label>
            <small>{ta?'OTP சேர்க்க வேண்டாம்.':'Leave out OTPs. Check the draft before saving.'}</small>
            <div className="form-actions">
              <button className="btn-secondary" onClick={()=>{setShowSMS(false);setSmsText('')}}><X size={14}/>{tr('Cancel')}</button>
              <button className="btn-primary" onClick={handleSMSParse} disabled={!smsText.trim()}>{ta?'சரிபார்':'Review SMS'}</button>
            </div>
          </div>}

          {subscriptions.length > 0 && !showAdd && !showSMS && !showOCR && (
            <div className="home-section">
              <div className="section-label mb-8">🔄 FREQUENT SPENDING CATEGORIES</div>
              <div className="hscroll">
                {subscriptions.map((s, i) => (
                  <div key={i} className="stat-card sub-card">
                    <div className="sub-icon">{s.icon}</div>
                    <div className="sub-name">{s.name}</div>
                    <div className="stat-value sub-avg" style={{ color: 'var(--cosmos-400)' }}>₹{Math.round(s.total/s.count)}/avg</div>
                    <div className="body-s text-tertiary">{s.count}x logged</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {showAdd && (
            <fieldset className="entry-form mb-20" disabled={saving}>
              {origin&&<p role="status">{origin} · {ta?'தொகை, வகை, பெயர் சரிபார்க்கவும்.':'Check amount, category and name. Nothing saved yet.'}</p>}
              <div className="type-tabs">
                <button className={`type-tab${type === 'expense' ? ' active expense' : ''}`} onClick={() => { setType('expense'); setCategory(CATEGORIES[0]) }}><TrendingDown size={16} /> {tr("Expense")}</button>
                <button className={`type-tab${type === 'income' ? ' active income' : ''}`} onClick={() => { setType('income'); setCategory(INCOME_CATS[0]) }}><TrendingUp size={16} /> {tr("Income")}</button>
              </div>
              <div className="form-group"><label>Amount (₹)</label>
                <input className="form-input big-input" aria-label="Amount" inputMode="decimal" type="number" step="0.01" min="0.01" placeholder="0" value={amount} onChange={e => setAmount(e.target.value)} autoFocus />
                <div className="pill-bar" style={{ marginTop: 8 }}>
                  {QUICK_AMOUNTS.map(a => (
                    <button key={a} className={`pill-btn${amount === String(a) ? ' active' : ''}`} onClick={() => setAmount(String(a))}>₹{a}</button>
                  ))}
                </div>
              </div>
              <div className="form-group"><label>{tr("Category")}</label>
                <div className="cat-grid">
                  {(type === 'expense' ? CATEGORIES : INCOME_CATS).map(c => (
                    <button key={c} className={`cat-chip${category === c ? ' active' : ''}`} onClick={() => setCategory(c)}>{c}</button>
                  ))}
                </div>
              </div>
              <div className="form-group"><label>{tr("Note (optional)")}</label>
                <input className="form-input" maxLength={160} placeholder="What was this for?" value={note} onChange={e => setNote(e.target.value)} />
              </div>
              <div className="form-actions">
                <button className="btn-secondary" onClick={discardDraft}>{tr("Cancel")}</button>
                <button className="btn-primary" style={{ flex: 2 }} onClick={submit} disabled={saving || !validAmount(amount)}>
                  <Check size={16} /> {type === 'expense' ? tr('Add Expense') : tr('Add Income')}
                </button>
              </div>
            </fieldset>
          )}

          {txns.length === 0 ? (
            <div className="empty-state-card">
              <div className="empty-emoji">💰</div>
              <h3>No entries this month</h3>
              {offset === 0 && <p>Tap + to add your first entry!</p>}
            </div>
          ) : txns.map(t => (
            <div key={t.id} className="txn-item">
              <div className="txn-icon">{txnIcon(t)}</div>
              <div className="txn-info">
                <div className="txn-name">{txnName(t)}</div>
                <div className="txn-cat">{formatDate(t.created_at)}</div>
              </div>
              <div className="flex items-center gap-2">
                <div className={`txn-amount ${t.type}`}>{t.type === 'income' ? '+' : '-'}₹{Number(t.amount)}</div>
                <button disabled={saving} aria-label="Delete transaction" className="btn-ghost delete-ghost" onClick={() => removeTxn(t.id)}><Trash2 size={14} /></button>
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  )
}
