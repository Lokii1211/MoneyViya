import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../lib/store'
import { api } from '../lib/supabase'
import { Calendar, Zap, ArrowLeft } from 'lucide-react'

export default function Review() {
  const { phone } = useApp()
  const nav = useNavigate()
  const [review, setReview] = useState(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('weekly')

  useEffect(() => {
    let current = true
    setLoading(true)
    api.chat(phone, tab === 'weekly' ? 'weekly review' : 'monthly review').then(r => {
      if (!current) return
      setReview(r.reply || 'No review data available yet. Keep tracking your finances!')
      setLoading(false)
    }).catch(() => { if (current) { setReview('Could not load review.'); setLoading(false) } })
    return () => { current = false }
  }, [phone, tab])

  return (
    <div className="page">
      <header className="page-header"><div className="header-left"><button className="back-btn" onClick={() => nav(-1)}><ArrowLeft size={20}/></button><h2>Life Review</h2></div></header>
      <div className="type-tabs">
        <button className={'type-tab' + (tab === 'weekly' ? ' active expense' : '')} onClick={() => setTab('weekly')}><Calendar size={16} /> Weekly</button>
        <button className={'type-tab' + (tab === 'monthly' ? ' active income' : '')} onClick={() => setTab('monthly')}><Calendar size={16} /> Monthly</button>
      </div>

      <button className="btn-secondary" onClick={() => nav('/report')}>View monthly totals from Money</button>
      <div className="review-card">
        <div className="review-header"><Zap size={18} className="accent-icon" /><h3>AI Insights</h3></div>
        {loading ? (
          <div className="review-loading">Analyzing your data...</div>
        ) : (
          <div className="review-content" style={{whiteSpace:'pre-wrap'}}>{review}</div>
        )}
      </div>
    </div>
  )
}
