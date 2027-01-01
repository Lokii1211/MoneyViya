import { Shield, Lock, Eye, Database, Trash2, Download, Mail } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useDocumentMeta } from '../lib/useDocumentMeta'

export default function Privacy() {
  const nav = useNavigate()
  useDocumentMeta({
    title: 'Privacy Policy | Viya',
    description: 'How Viya processes your account, transactions, chat and exports.',
    path: '/privacy',
  })

  const sections = [
    {
      id: 'data', icon: <Database size={20}/>, title: 'Your Data',
      content: "Viya stores your profile and the entries you add in Supabase. Sign out on shared devices. Your session is saved in this browser until you sign out or it expires.",
    },
    {
      id: 'encryption', icon: <Lock size={20}/>, title: 'Encryption & Security',
      content: "Passwords are checked on the server. Never send OTPs, passwords, full card numbers or bank credentials in chat or receipt images.",
    },
    {
      id: 'ai', icon: <Eye size={20}/>, title: 'AI & Chat Privacy',
      content: "Chat can send your message, recent conversation, relevant records and uploaded documents to Groq to interpret your request. When enabled, OpenAI processes text for search embeddings. The goal planner can send the current message to Groq to identify missing details. Confirmed goals, habits and entries are saved in your account. A calendar file contains a generic reminder. Imported events are managed in your calendar. Use manual entry to skip chat.",
    },
    {
      id: 'gmail', icon: <Mail size={20}/>, title: 'Gmail Access (Email Intelligence)',
      content: "Gmail connection is unavailable in this version.",
    },
    {
      id: 'whatsapp', icon: <Shield size={20}/>, title: 'WhatsApp Integration',
      content: "Coming soon. WhatsApp login, delivery and chat are currently disabled.",
    },
    {
      id: 'delete', icon: <Trash2 size={20}/>, title: 'Data Deletion',
      content: "Use Delete Account in Settings. If the app cannot confirm removal, do not assume your records were deleted. Export the information you need first.",
    },
    {
      id: 'export', icon: <Download size={20}/>, title: 'Data Export',
      content: "Open Money and choose Export CSV to download transactions from a selected month. The file will remain on your device until you delete it.",
    },
  ]

  return (
    <div className="page">
      <div className="page-header">
        <div style={{display:'flex', alignItems:'center', gap:8}}>
          <button style={{background:'none', border:'none', cursor:'pointer', padding:4, color:'var(--text)'}} onClick={() => nav(-1)}><ArrowLeft size={20}/></button>
          <h2 style={{fontSize:22, fontWeight:800}}>Privacy & Security</h2>
        </div>
      </div>

      {/* Trust banner */}
      <div style={{background:'linear-gradient(135deg, var(--primary-dim), var(--cyan-dim))', border:'1px solid var(--border2)', borderRadius:16, padding:'20px', marginBottom:20, textAlign:'center'}}>
        <Shield size={32} style={{color:'var(--primary)', marginBottom:8}} />
        <div style={{fontSize:16, fontWeight:800, marginBottom:4}}>Your data in Viya</div>
        <div style={{fontSize:13, color:'var(--text2)', lineHeight:1.5}}>Read how Viya handles what you enter and which providers help process it.</div>
      </div>

      {/* Sections — always fully visible, not hidden behind clicks: this is a
          legal/compliance page, reviewed by people (and automated tools) who
          shouldn't have to click through an accordion to see the actual text. */}
      <div style={{display:'flex', flexDirection:'column', gap:10}}>
        {sections.map(s => (
          <div key={s.id} style={{background:'var(--surface)', border:'1px solid var(--border)', borderRadius:14, padding:16}}>
            <div style={{display:'flex', alignItems:'center', gap:14, marginBottom:10}}>
              <div style={{color:'var(--primary)', flexShrink:0}}>{s.icon}</div>
              <div style={{fontSize:14, fontWeight:700}}>{s.title}</div>
            </div>
            <div style={{fontSize:13, color:'var(--text2)', lineHeight:1.7, whiteSpace:'pre-line'}}>
              {s.content}
            </div>
          </div>
        ))}
      </div>

      <div style={{textAlign:'center', marginTop:24, fontSize:12, color:'var(--text3)', lineHeight:1.6}}>
        <p>We record which page led to registration, such as the calculator or a challenge invitation. We do not attach the inviting friend’s identity. Your latest pricing vote is linked to your account. We store the email you provide for Android testing with your consent. It is used only to arrange the Google Play test invitation. Remove it under Android testing or delete your account.</p>
        <p style={{marginBlock:14}}>Optional check-ins record a date. Android reminders are scheduled on this device. Optional health logs, purchases, bills, goals and chats remain linked to your account until removed. Sign out to clear the local session. For questions, visit <a href="/help">Help</a>.</p>
        <a href="/account-deletion">Delete your account and data</a>
        <p>Last updated: January 2027</p>
      </div>
    </div>
  )
}
