import {photoJPEG} from '../lib/photo'
import {tr,getLang} from '../lib/i18n'
import { continuePlan } from '../lib/coach'
import CoachCard from '../components/CoachCard'
import { coachReply } from '../lib/coachReply'
import { viyaFetch } from '../lib/platform'
import { sessionHeaders } from '../lib/account'
import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../lib/store'
import { api } from '../lib/supabase'
import { Send, Mic, Paperclip, X, ChevronDown, Zap, CheckCircle, AlertTriangle, TrendingUp, Target, BarChart3, Bell, Plus, Trash2, Clock, ArrowLeft, Volume2, VolumeX } from 'lucide-react'
import { timeAgo } from '../lib/utils'

// ── Suggestion chips ──────────────────────────────────────────────────────────
const SUGGESTIONS = [
  { text: 'Bike ₹60,000 vaanganum in 6 months', emoji: '💰' },
  { text: 'Spent 500 on lunch', emoji: '🍔' },
  { text: 'Done with morning workout', emoji: '🏋️' },
  { text: 'How much did I earn this month?', emoji: '📈' },
  { text: 'Remind me daily at 9pm', emoji: '🔔' },
  { text: 'Show my goals', emoji: '📊' },
]

// ── Quick actions ─────────────────────────────────────────────────────────────
const QUICK_ACTIONS = [
  { emoji: '💸', label: 'Expense', prompt: 'Spent ₹' },
  { emoji: '🎯', label: 'Goal', prompt: 'Create goal: ' },
  { emoji: '✅', label: 'Check-in', prompt: 'Done with ' },
  { emoji: '🔔', label: 'Reminder', prompt: 'Remind me at ' },
  { emoji: '📊', label: 'Brief', prompt: 'Give me my morning briefing' },
  { emoji: '🧠', label: 'Remember', prompt: 'Remember that ' },
  { emoji: '💊', label: 'Medicine', prompt: 'Took my medicine' },
  { emoji: '🚶', label: 'Health', prompt: 'Walked 8000 steps today' },
]

// ── Markdown formatter ────────────────────────────────────────────────────────
function fmt(text) {
  if (!text) return ''
  return String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/`(.*?)`/g, '<code class="inline-code">$1</code>')
    .replace(/\n/g, '<br/>')
}

// ── Action badge component ────────────────────────────────────────────────────
function ActionBadge({ action }) {
  const map = {
    expense:    { icon: '💸', label: `₹${action.amount} logged`, color: '#00E5B0', bg: 'rgba(0,229,176,0.12)' },
    income:     { icon: '💰', label: `₹${action.amount} income`, color: '#00E5B0', bg: 'rgba(0,229,176,0.1)' },
    reminder:   { icon: '🔔', label: `Reminder: ${action.title || action.text} at ${action.time}`, color: '#7C6AF9', bg: 'rgba(124,106,249,0.12)' },
    habit:      { icon: '🔥', label: `${action.name} — ${action.streak}d streak!`, color: '#FF9500', bg: 'rgba(255,149,0,0.12)' },
    habit_already: { icon: '✅', label: `${action.name} already done`, color: '#888', bg: 'rgba(136,136,136,0.1)' },
    goal:       { icon: '🎯', label: `Goal: ${action.name} (₹${action.target?.toLocaleString('en-IN')})`, color: '#7C6AF9', bg: 'rgba(124,106,249,0.12)' },
    new_habit:  { icon: '✨', label: `New habit: ${action.name}`, color: '#00E5B0', bg: 'rgba(0,229,176,0.1)' },
    health:     { icon: '❤️', label: `Health logged${action.steps ? ` · ${action.steps.toLocaleString()} steps` : ''}${action.water ? ` · ${action.water} glasses` : ''}`, color: '#FF7062', bg: 'rgba(255,112,98,0.12)' },
    memory:     { icon: '🧠', label: `Remembered: ${action.key}`, color: '#7C6AF9', bg: 'rgba(124,106,249,0.1)' },
    habit_not_found: { icon: '⚠️', label: `Habit not found — add it first!`, color: '#FF9500', bg: 'rgba(255,149,0,0.1)' },
  }
  if (action.ok === false) return <small role="alert">Couldn’t save. Please retry.</small>
  if (action.duplicate) return <small>Already recorded</small>
  const cfg = map[action.type] || { icon: '✅', label: action.type, color: '#00E5B0', bg: 'rgba(0,229,176,0.1)' }
  return (
    <div className="action-badge" style={{ background: cfg.bg, borderColor: cfg.color + '40' }}>
      <span className="action-badge-icon">{cfg.icon}</span>
      <span className="action-badge-label" style={{ color: cfg.color }}>{cfg.label}</span>
    </div>
  )
}

// ── Smart card type detector ──────────────────────────────────────────────────
function detectCard(content) {
  if (!content) return null
  const l = content.toLowerCase()
  if (l.includes('overdue') || l.includes('⚠️') || l.includes('warning') || l.includes('alert')) return 'warning'
  if (l.includes('✅') && (l.includes('logged') || l.includes('created') || l.includes('set') || l.includes('done'))) return 'success'
  if (l.includes('💡') || l.includes('tip:') || l.includes('noticed') || l.includes('insight')) return 'insight'
  if ((l.includes('this week') || l.includes('this month')) && l.includes('₹')) return 'report'
  if (l.includes('goal') && l.includes('%')) return 'goal'
  return null
}

const CARD_CFG = {
  success: { border: '#00E5B0', icon: <CheckCircle size={13} color="#00E5B0"/>, label: 'Done' },
  insight: { border: '#7C6AF9', icon: <TrendingUp size={13} color="#7C6AF9"/>, label: 'Insight' },
  warning: { border: '#FF7062', icon: <AlertTriangle size={13} color="#FF7062"/>, label: 'Alert' },
  report:  { border: '#5514FF', icon: <BarChart3 size={13} color="#5514FF"/>, label: 'Report' },
  goal:    { border: '#FFB800', icon: <Target size={13} color="#FFB800"/>, label: 'Goal' },
}

// ── Contextual quick replies ──────────────────────────────────────────────────
function getQuickReplies(last) {
  if(!last)return []
  if(/viya guide|emergency fund|savings? goal/i.test(last))
    return ['My goals','Plan a purchase','Daily reminder']
  if(/habit|streak|workout|reminder/i.test(last))
    return ['Habits','Reminders','Tomorrow target']
  if(/expense|₹|spent|summary/i.test(last))
    return ['Today expenses','This week','This month']
  return ['My goals','Today expenses']
}

// ── Main Chat component ───────────────────────────────────────────────────────
export default function Chat() {
  const { phone, user } = useApp()
  const nav = useNavigate()
  const [messages, setMessages] = useState([])
  const sending=useRef(false)
  const openPlans=useRef(new WeakMap())
  const [fileNotice, setFileNotice] = useState('')
  const readingFile = useRef(false)
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [showActions, setShowActions] = useState(false)
  const [showAttach, setShowAttach] = useState(false)
  const [voiceOpen, setVoiceOpen] = useState(false)
  const [recording, setRecording] = useState(false)
  const [recTime, setRecTime] = useState(0)
  const [voiceTranscript, setVoiceTranscript] = useState('')
  const [voiceSupported] = useState(() => typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition))
  const [showScrollBtn, setShowScrollBtn] = useState(false)
  const [speakingIndex, setSpeakingIndex] = useState(null)
  const endRef = useRef(null)
  const inputRef = useRef(null)
  const fileRef = useRef(null)
  const scrollAreaRef = useRef(null)
  const recTimerRef = useRef(null)
  const recognitionRef = useRef(null)

  const speakText = (text, idx) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return
    if (speakingIndex === idx) {
      window.speechSynthesis.cancel()
      setSpeakingIndex(null)
      return
    }
    window.speechSynthesis.cancel()
    const cleanText = (text || '')
      .replace(/[*_`#]/g, '')
      .replace(/<[^>]*>/g, '')
      .replace(/https?:\/\/\S+/g, '')
      .trim()
    if (!cleanText) return

    const utter = new SpeechSynthesisUtterance(cleanText)
    utter.lang=getLang()+'-IN'
    utter.rate = 1.0
    utter.pitch = 1.0

    try {
      const voices = window.speechSynthesis.getVoices()
      const inVoice = voices.find(v => v.lang===utter.lang || v.lang.startsWith(getLang()+'-'))
      if (inVoice) utter.voice = inVoice
    } catch { /* use default voice */ }

    utter.onend = () => setSpeakingIndex(null)
    utter.onerror = () => setSpeakingIndex(null)
    setSpeakingIndex(idx)
    window.speechSynthesis.speak(utter)
  }

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel()
      }
    }
  }, [])

  const name = user?.name || 'there'
  const hour = new Date().getHours()
  const greet = hour < 12 ? '☀️ Good morning' : hour < 18 ? '🌤️ Good afternoon' : '🌙 Good evening'

  const welcomeMsg = {
    role: 'assistant',
    content: `${greet}, ${name.split(' ')[0]}! 👋\n\nWhat are you saving for? Try **“Bike ₹60k in 6 months, salary ₹30k, expenses ₹22k”**. I’ll work out a daily target and show you what fits.\n\nReview your plan before saving. General AI chat can log actions. Keep PINs, bank details and passwords out of chat.`,
    time: new Date().toISOString(),
  }

  useEffect(() => {
    setMessages([welcomeMsg])
    if (!phone) return
    let current=true
    api.getChatHistory(phone, 20).then(history => {
      if (current && history?.length > 0) {
        const msgs = history.reverse().map(h => ({ role: h.role, content: h.content, time: h.created_at }))
        setMessages(prev => prev.length===1 ? [prev[0], ...msgs] : prev)
      }
    })
    return ()=>{current=false}
  }, [phone])

  useEffect(() => {
    const mode=window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'
    if(messages.at(-1)?.draft&&!loading){
      const row=scrollAreaRef.current?.querySelectorAll('.chat-row.assistant')
      row?.[row.length-1]?.scrollIntoView({behavior:mode,block:'start'})
    }else endRef.current?.scrollIntoView({behavior:mode,block:'end'})
  }, [messages, loading])

  const onScroll = useCallback(() => {
    const el = scrollAreaRef.current
    if (!el) return
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    setShowScrollBtn(distFromBottom > 200)
  }, [])

  const scrollToBottom = () => endRef.current?.scrollIntoView({ behavior: 'smooth' })

  const [voiceError,setVoiceError]=useState('')
  const [attachment,setAttachment]=useState(false)
  useLayoutEffect(()=>{
    const field=inputRef.current
    if(!field)return
    // A wrapped placeholder contributes to scrollHeight on narrow devices.
    function resize() {
      field.style.height='40px'
      if (field.value) field.style.height=Math.max(40,Math.min(106,field.scrollHeight))+'px'
    }
    resize()
    window.addEventListener('resize',resize)
    return () => window.removeEventListener('resize',resize)
  },[input])

  function stopRecording(){
    clearInterval(recTimerRef.current)
    const rec=recognitionRef.current
    recognitionRef.current=null
    if(rec){
      rec.onend=rec.onresult=rec.onerror=null
      rec.abort()
    }
    setRecording(false)
  }
  useEffect(()=>()=>{clearInterval(recTimerRef.current)
    const rec=recognitionRef.current
    recognitionRef.current=null
    rec?.abort()
  },[])

  function startRecording(){
    if(!voiceSupported||recognitionRef.current)return
    setVoiceError('');setVoiceTranscript('');setRecTime(0)
    try{
      const SR=window.SpeechRecognition||window.webkitSpeechRecognition
      const rec=new SR()
      recognitionRef.current=rec
      rec.lang=getLang()+'-IN'
      rec.continuous=true
      rec.interimResults=true
      rec.onresult=e=>{
        if(rec===recognitionRef.current)setVoiceTranscript(Array.from(e.results,r=>r[0].transcript).join(' ').trim())
      }
      rec.onerror=e=>{
        if(rec!==recognitionRef.current)return
        setVoiceError(e.error==='not-allowed'?'Allow microphone access or use keyboard dictation.':'Speech unavailable. Try again or use keyboard dictation.')
        stopRecording()
      }
      rec.onend=()=>{if(rec===recognitionRef.current)stopRecording()}
      rec.start()
      setRecording(true)
      recTimerRef.current=setInterval(()=>setRecTime(t=>t+1),1000)
    }catch{stopRecording();setVoiceError('Microphone unavailable. Try keyboard dictation.')}
  }

  const sendMsg = async (text) => {
    const msg = (text || input).trim()
    if (!msg || loading || sending.current || readingFile.current) return
    sending.current=true
    const documentMode=attachment && !text
    if(!text){setAttachment(false);setFileNotice('');setInput('')}
    if(!text&&inputRef.current)inputRef.current.style.height='auto'
    setShowActions(false)
    setShowAttach(false)

    const userMsg = { privatePlan:documentMode, role: 'user', content: msg, time: new Date().toISOString() }
    setMessages(prev => [...prev, userMsg])
    setLoading(true)

    try {
      const last=messages.at(-1)?.draft
      const updated=!documentMode&&continuePlan(openPlans.current.get(last),msg)
      const coached=documentMode?null:updated
        ?{draft:updated,reply:!updated.target?'What’s the total price? Try “₹12k”.':!updated.count?'How long do you have? Try “6 months”.':'Plan updated. Check the numbers before saving.'}
        :await coachReply(msg,phone,user)
      if(coached){
        setMessages(prev=>[...prev.slice(0,-1).map(m=>updated&&m.draft===last?{...m,draft:null}:m),{...userMsg,privatePlan:true},{
          role:'assistant',content:coached.reply,renewals:coached.renewals,draft:coached.draft,privatePlan:true,time:new Date().toISOString()}])
        return
      }
      // Keep financial drafts out of follow-up model history.
      const history = messages.filter(m=>!m.privatePlan).slice(-10).map(m => ({ role: m.role, content: m.content }))
      const { reply, actions_executed } = await api.chat(phone, msg, documentMode?[]:history,documentMode)
      setMessages(prev => [...prev, {
        role: 'assistant',
        privatePlan:documentMode, content: reply,
        time: new Date().toISOString(),
        actions: actions_executed || [],
      }])
    } catch {
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: '🤖 Connection issue. Check your internet and try again!',
        time: new Date().toISOString(),
        actions: [],
      }])
    } finally {
      sending.current=false
      setLoading(false)
    }
  }

  const handleKey = (e) => {
    if (!e.nativeEvent.isComposing && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMsg() }
  }

  const TEXT_FILE_TYPES = ['text/plain', 'text/csv', 'application/json']
  const fileToBase64 = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result.split(',')[1] || '')
    reader.onerror = reject
    reader.readAsDataURL(file)
  })

  const reviewFile = async file => {
    if (!file || readingFile.current || loading) return
    const text = TEXT_FILE_TYPES.includes(file.type) || /\.(txt|csv|json)$/i.test(file.name)
    const image = file.type.startsWith('image/')
    const pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
    if (!text && !image && !pdf) return setFileNotice('Choose an image, PDF, TXT, CSV or JSON file.')
    if (file.size > (text ? 200000 : image ? 16000000 : 3000000)) {
      return setFileNotice(text ? 'Choose a text file up to 200 KB.' : 'Choose an photo up to 16 MB or PDF up to 3 MB.')
    }
    readingFile.current = true
    setFileNotice('Reading the file…')
    try {
      let content
      if (text) {
        content = await file.text()
      } else {
        const kind = image ? 'image' : 'pdf'
        const resp = await viyaFetch('/api/chat?action=extract_' + kind, {
          method: 'POST', headers: sessionHeaders(),
          body: JSON.stringify({ [kind]: image ? await photoJPEG(file) : await fileToBase64(file), phone }),
        })
        if (!resp.ok) throw new Error()
        const data = await resp.json()
        content = image ? data.description : data.text
      }
      if (!content?.trim()) throw new Error()
      setAttachment(true)
      setInput(prev => [prev, content.slice(0, 4000)].filter(Boolean).join('\n\n'))
      setFileNotice((pdf ? 'Up to 10 pages. ' : '') + 'Read-only review · first 4,000 characters. Remove private details before sending.')
      requestAnimationFrame(() => {
        const field = inputRef.current
        if (field) { field.focus() }
      })
    } catch {
      setFileNotice('Could not read that file. Try a clear image, unlocked PDF or plain text.')
    } finally {
      readingFile.current = false
    }
  }

  const handleFile = e => {
    const file = e.target.files?.[0]
    e.target.value = ''
    reviewFile(file)
  }

  const lastAI = [...messages].reverse().find(m => m.role === 'assistant')
  const quickReplies = messages.length > 2 && !lastAI?.privatePlan ? getQuickReplies(lastAI?.content || '') : []

  return (
    <div className="chat-root">
      {/* Hidden file input */}
      <input ref={fileRef} type="file" className="sr-only" style={{display:'none'}} onChange={handleFile}
        accept="image/*,.pdf,.txt,.csv,.json" />

      {/* Header */}
      <div className="chat-hdr">
        <button className="back-btn" aria-label="Home" onClick={() => nav("/")} style={{ flexShrink: 0 }}><ArrowLeft size={20}/></button>
        <div className="chat-hdr-avatar">
          <img src="/logo-192.png?v=510" alt="Viya" className="chat-hdr-img" />
          <div className="chat-hdr-dot" />
        </div>
        <div className="chat-hdr-info">
          <div className="chat-hdr-name">Viya AI</div>
          <div className="chat-hdr-sub">
            <span className="chat-hdr-live" />
            Money & habits
          </div>
        </div>
        <button className="chat-brief-pill" onClick={() => sendMsg('Give me my morning briefing')} title="Daily brief">
          <Zap size={13} /> Brief
        </button>
      </div>

      <nav className="coach-shortcuts" aria-label="Money coach">
        {['Today','Tomorrow','This week','This month','Plan a purchase','My goals','Daily reminder'].map((prompt,i)=><button key={prompt} disabled={loading} onClick={()=>sendMsg(["Today expenses","Tomorrow target"][i]||prompt)}>{tr(prompt)}</button>)}
      </nav>
      <div className="chat-history">
      <div className="chat-msgs" ref={scrollAreaRef} onScroll={onScroll}>

        {/* Suggestions — only at start */}
        {messages.length <= 2 && (
          <div className="chat-suggestions-grid">
            <div className="chat-suggestions-label">Try asking:</div>
            <div className="chat-suggestions-row">
              {SUGGESTIONS.map((s, i) => (
                <button key={i} className="chat-suggestion-chip" onClick={() => { setAttachment(false); setFileNotice(""); setInput(s.text); inputRef.current?.focus() }}>
                  <span>{s.emoji}</span>
                  <span>{s.text}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) => {
          const card = m.role === 'assistant' ? detectCard(m.content) : null
          const cardCfg = card ? CARD_CFG[card] : null

          return (
            <div key={i} className={`chat-row ${m.role}`}>
              {m.role === 'assistant' && (
                <img src="/logo-192.png?v=510" alt="Viya" className="chat-row-avatar" />
              )}
              <div className="chat-row-col">
                {/* Action badges — show above the bubble */}
                {m.role === 'assistant' && m.actions?.length > 0 && (
                  <div className="chat-actions-strip">
                    {m.actions.map((a, ai) => <ActionBadge key={ai} action={a} />)}
                  </div>
                )}

                <div className={`chat-bubble ${m.role}${card ? ` chat-card-${card}` : ''}`}
                  style={cardCfg ? { borderLeftColor: cardCfg.border } : undefined}>
                  {cardCfg && (
                    <div className="chat-card-label">
                      {cardCfg.icon}
                      <span style={{ color: cardCfg.border }}>{cardCfg.label}</span>
                    </div>
                  )}
                  <div dangerouslySetInnerHTML={{ __html: fmt(m.content) }} />
                </div>
                {m.renewals&&<button className="btn-secondary" onClick={()=>nav('/subscriptions')}>{getLang()==='ta'?'சந்தாக்கள்':'Review renewals'} →</button>}
                {m.draft&&<CoachCard draft={m.draft} phone={phone} openPlans={openPlans.current}/>}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: m.role === 'assistant' ? 'flex-start' : 'flex-end', gap: 8 }}>
                  <div className={`chat-time ${m.role}`}>
                    {m.time ? timeAgo(m.time) : ''}
                  </div>
                  {m.role === 'assistant' && (
                    <button
                      onClick={() => speakText(m.content, i)}
                      title={speakingIndex === i ? 'Stop listening' : 'Listen to message'}
                      aria-label="Read message aloud"
                      style={{
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        padding: '2px 6px',
                        color: speakingIndex === i ? 'var(--primary, #00E5B0)' : 'var(--text3, #888)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 3,
                        fontSize: 11,
                        borderRadius: 6,
                        transition: 'color 0.2s',
                      }}
                    >
                      {speakingIndex === i ? <VolumeX size={12} /> : <Volume2 size={12} />}
                      <span style={{ fontSize: 10 }}>{speakingIndex === i ? 'Stop' : 'Listen'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )
        })}

        {/* Typing indicator */}
        {loading && (
          <div className="chat-row assistant">
            <img src="/logo-192.png?v=510" alt="Viya" className="chat-row-avatar" />
            <div className="chat-bubble assistant chat-typing-bubble">
              <div className="chat-typing-dots">
                {[0,1,2].map(i => <span key={i} className="typing-dot" style={{animationDelay:`${i*0.15}s`}} />)}
              </div>
              <span className="chat-typing-label">Viya is thinking...</span>
            </div>
          </div>
        )}
        <div ref={endRef} style={{height: 4}} />
      </div>

      {/* Scroll-to-bottom button */}
      {showScrollBtn && (
        <button className="chat-scroll-btn" onClick={scrollToBottom} aria-label="Scroll to bottom">
          <ChevronDown size={18} />
        </button>
      )}

      </div>
      {/* Quick replies */}
      {quickReplies.length > 0 && !loading && messages.length > 2 && (
        <div className="chat-replies-row">
          {quickReplies.map((r, i) => (
            <button key={i} onClick={() => ['Habits','Reminders'].includes(r)?nav('/'+r.toLowerCase()):sendMsg(r)} className="chat-reply-pill">{tr(r)}</button>
          ))}
        </div>
      )}

      {/* Quick Actions grid */}
      {showActions && (
        <div className="chat-qa-panel">
          <div className="chat-qa-header">
            <span className="chat-qa-title">⚡ Quick Actions</span>
            <button onClick={() => setShowActions(false)} className="chat-qa-close"><X size={16}/></button>
          </div>
          <div className="chat-qa-grid">
            {QUICK_ACTIONS.map((a, i) => (
              <button key={i} className="chat-qa-btn"
                onClick={() => { setAttachment(false); setFileNotice(""); setInput(a.prompt); setShowActions(false); inputRef.current?.focus() }}>
                <span className="chat-qa-emoji">{a.emoji}</span>
                <span className="chat-qa-label">{a.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Attach menu */}
      {showAttach && (
        <div className="chat-attach-panel">
          {[
            { id: 'photo', emoji: '📷', label: 'Camera', desc: 'Take receipt photo' },
            { id: 'gallery', emoji: '🖼️', label: 'Gallery', desc: 'From your photos' },
            { id: 'doc', emoji: '📄', label: 'Document', desc: 'PDF, CSV, TXT, JSON' },
          ].map(opt => (
            <button key={opt.id} className="chat-attach-opt"
              onClick={() => {
                setShowAttach(false)
                if (fileRef.current) {
                  fileRef.current.accept = opt.id === 'doc' ? '.pdf,.txt,.csv,.json' : 'image/*'
                  if (opt.id === 'photo') fileRef.current.capture = 'environment'
                  else fileRef.current.removeAttribute('capture')
                  fileRef.current.click()
                }
              }}>
              <span className="chat-attach-emoji">{opt.emoji}</span>
              <div>
                <div className="chat-attach-label">{opt.label}</div>
                <div className="chat-attach-desc">{opt.desc}</div>
              </div>
            </button>
          ))}
          <button className="chat-attach-close" onClick={() => setShowAttach(false)}><X size={16}/></button>
        </div>
      )}

      {fileNotice && <div role="status" style={{padding:'8px 16px',fontSize:13}}>{fileNotice}</div>}
      {/* Input bar */}
      <div className="chat-bar">
        <button className="chat-bar-btn"
          onClick={() => { setShowActions(!showActions); setShowAttach(false) }}
          aria-label="Quick actions"
          title="Quick actions">
          <Plus size={20} />
        </button>

        <button className="chat-bar-btn"
          onClick={() => { setShowAttach(!showAttach); setShowActions(false) }}
          aria-label="Attach file"
          title="Attach file">
          <Paperclip size={18} />
        </button>

        <div className="chat-bar-input-wrap">
          <textarea
            ref={inputRef}
            className="chat-bar-input"
            placeholder={tr("Ask Viya anything...")}
            value={input}
            rows={1}
            aria-label={tr('Ask Viya anything...')}
            onChange={e => { setInput(e.target.value); if(!e.target.value){setAttachment(false);setFileNotice('')} }}
            onKeyDown={handleKey}
            onPaste={async e => {
              const imgItem = Array.from(e.clipboardData?.items || []).find(i => i.type.startsWith('image/'))
              if (!imgItem) return
              e.preventDefault()
              const file = imgItem.getAsFile()
              reviewFile(file)
            }}
          />
        </div>

        {input.trim() ? (
          <button onClick={() => sendMsg()} disabled={loading} className="chat-bar-send send" aria-label={tr("Send")}>
            <Send size={18} />
          </button>
        ) : (
          <button onClick={() => {setVoiceError("");setVoiceTranscript("");setVoiceOpen(true)}} className="chat-bar-send voice" aria-label="Voice">
            <Mic size={18} />
          </button>
        )}
      </div>

      {/* Voice overlay */}
      {voiceOpen && (
        <div className="voice-overlay">
          <button aria-label="Close voice" className="voice-close" onClick={() => { setVoiceOpen(false); stopRecording(); setRecTime(0) }}>
            <X size={22} />
          </button>

          <div className="voice-orb-wrap">
            {recording && [0,1,2].map(i => (
              <div key={i} className="voice-ring" style={{ animationDelay: `${i * 0.4}s`, inset: -24 - i * 20 }} />
            ))}
            <div className={`voice-orb ${recording ? 'active' : ''}`}>
              <Mic size={40} color="white" />
            </div>
          </div>

          <div className="voice-timer">
            {String(Math.floor(recTime/60)).padStart(2,'0')}:{String(recTime%60).padStart(2,'0')}
          </div>
          <div className="voice-hint">
            {voiceError || (!voiceSupported ? "Your browser can't transcribe speech — type instead" : recording ? 'Listening... speak clearly' : voiceTranscript?'Check your words before sending':'Tap to start')}
          </div>
          {voiceTranscript && <div className="voice-transcript">{voiceTranscript}</div>}

          {recording && (
            <div className="voice-wave">
              {Array.from({length:20}).map((_,i) => (
                <div key={i} className="voice-bar" style={{ animationDelay: `${i*0.06}s` }} />
              ))}
            </div>
          )}

          <div className="voice-controls">
            {recording ? <button className="voice-cancel" onClick={()=>recognitionRef.current?.stop()}>Stop</button> :
              voiceSupported && <button className="voice-start" onClick={startRecording}>{voiceTranscript?'Try again':'Start Recording'}</button>}
            {voiceTranscript && <button className="voice-send-btn" onClick={()=>{
              stopRecording();setVoiceOpen(false);setInput(voiceTranscript);setRecTime(0)
              requestAnimationFrame(()=>inputRef.current?.focus())
            }}>Review text</button>}
          </div>
        </div>
      )}
    </div>
  )
}
