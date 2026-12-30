import { HelpCircle, MessageCircle, Mail, ChevronRight, ExternalLink, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useDocumentMeta } from '../lib/useDocumentMeta'

const FAQS = [
  { q: 'How do I log a purchase?', a: 'Open Money, choose Add and enter the amount and category. In chat, try “Lunch-ku ₹180 spend pannen”. Check Money to confirm the saved amount.' },
  { q: 'Where does my data go?', a: 'Viya stores entries in Supabase. Chat can send relevant records to an AI provider. See Privacy for details. Keep passwords, OTPs and full card numbers out of messages.' },
  { q: 'How can I export a month?', a: 'Open Money, use the arrows to choose a month and select Export CSV. Dates use Indian Standard Time.' },
  { q: 'How do I set a daily limit?', a: 'Use Budget to set a daily amount. Today’s remaining amount is your daily limit minus today’s logged expenses. Income does not increase that limit.' },
  { q: 'Can I delete my account?', a: 'Sign in, go to Settings, choose Delete Account and confirm with your current password. Export any entries you want to keep first.' },
  { q: 'What does Viya cost?', a: 'Basic tracking, savings goals and monthly CSV exports are free. The Plus survey does not start a subscription.' },
]

export default function Help() {
  const [expanded, setExpanded] = useState(null)
  const toggle = (id) => setExpanded(expanded === id ? null : id)
  useDocumentMeta({
    title: 'Help & FAQ | Viya',
    description: 'Answers on how Viya tracks expenses, protects your data, and exports a month — plus how to reach support.',
    path: '/help',
  })

  return (
    <div className="page">
      <div className="page-header">
        <h2 style={{fontSize:22, fontWeight:800}}>Help & Support</h2>
      </div>

      {/* Hero */}
      <div style={{background:'linear-gradient(135deg, var(--violet-dim), var(--primary-dim))', border:'1px solid var(--border2)', borderRadius:16, padding:'24px 20px', marginBottom:20, textAlign:'center'}}>
        <Sparkles size={32} style={{color:'var(--primary)', marginBottom:8}} />
        <div style={{fontSize:16, fontWeight:800, marginBottom:4}}>How can we help?</div>
        <div style={{fontSize:13, color:'var(--text2)'}}>Find answers to common questions below, or reach out to support.</div>
      </div>

      {/* Contact */}
      <div style={{display:'flex', gap:8, marginBottom:20}}>
        <a href="mailto:lokesh@viya.app" style={{flex:1, display:'flex', alignItems:'center', gap:10, padding:'14px', background:'var(--surface)', border:'1px solid var(--border)', borderRadius:12, textDecoration:'none', color:'var(--text)', fontFamily:'inherit'}}>
          <Mail size={20} style={{color:'var(--primary)'}}/> 
          <div><div style={{fontSize:13, fontWeight:700}}>Email Us</div><div style={{fontSize:11, color:'var(--text3)'}}>lokesh@viya.app</div></div>
        </a>
        <a href="https://wa.me/919003360494?text=Hi%20Viya%20Support" target="_blank" rel="noopener" style={{flex:1, display:'flex', alignItems:'center', gap:10, padding:'14px', background:'var(--surface)', border:'1px solid var(--border)', borderRadius:12, textDecoration:'none', color:'var(--text)', fontFamily:'inherit'}}>
          <MessageCircle size={20} style={{color:'var(--primary)'}}/> 
          <div><div style={{fontSize:13, fontWeight:700}}>WhatsApp</div><div style={{fontSize:11, color:'var(--text3)'}}>Chat with us</div></div>
        </a>
      </div>

      {/* FAQs */}
      <div style={{fontSize:14, fontWeight:800, marginBottom:12}}>Frequently Asked Questions</div>
      <div style={{display:'flex', flexDirection:'column', gap:6}}>
        {FAQS.map((f, i) => (
          <div key={i} style={{background:'var(--surface)', border:'1px solid var(--border)', borderRadius:14, overflow:'hidden'}}>
            <button onClick={() => toggle(i)} style={{display:'flex', alignItems:'center', gap:12, padding:'14px 16px', width:'100%', background:'none', border:'none', cursor:'pointer', fontFamily:'inherit', color:'var(--text)', textAlign:'left'}}>
              <HelpCircle size={16} style={{color:'var(--primary)', flexShrink:0}} />
              <div style={{flex:1, fontSize:13, fontWeight:700}}>{f.q}</div>
              <ChevronRight size={14} style={{color:'var(--text3)', transform:expanded === i ? 'rotate(90deg)' : 'none', transition:'transform 0.2s'}} />
            </button>
            {expanded === i && (
              <div style={{padding:'0 16px 14px 44px', fontSize:13, color:'var(--text2)', lineHeight:1.7, animation:'slideUp 0.2s var(--ease)'}}>
                {f.a}
              </div>
            )}
          </div>
        ))}
      </div>

      <div style={{textAlign:'center', marginTop:24, padding:16, background:'var(--surface)', borderRadius:14, border:'1px solid var(--border)'}}>
        <div style={{fontSize:14, fontWeight:700, marginBottom:4}}>Still need help?</div>
        <div style={{fontSize:12, color:'var(--text2)', marginBottom:10}}>Ask Viya about tracking your expenses. Check its answers against Money.</div>
        <a href="/chat?q=help+me+with+the+app" style={{display:'inline-flex', alignItems:'center', gap:6, padding:'10px 20px', background:'var(--primary)', color:'#fff', borderRadius:10, fontWeight:700, fontSize:13, textDecoration:'none'}}>
          <MessageCircle size={14}/> Ask Viya AI
        </a>
      </div>
    </div>
  )
}
