import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Sunrise, Target, ChartPie, CalendarClock, HeartPulse, Receipt, Wallet,
  Users, HandCoins, ChartColumn, Flame, AlarmClock, Brain, ScanLine, MessageCircle } from 'lucide-react'
import { useApp } from '../lib/store'
import { tr } from '../lib/i18n'
import { validPins, defaultPins } from '../lib/presentation'

const destinations = {
  expense: ['Add Expense', '/expenses?add=1', Plus],
  brief: ['Daily brief', '/morning-brief', Sunrise],
  goals: ['Goals', '/goals', Target],
  insights: ['Insights', '/insights', ChartPie],
  renewals: ['Renewals', '/subscriptions', CalendarClock],
  bills: ['Bills', '/bills', Receipt],
  budget: ['Budget', '/budget', Wallet],
  lending: ['Lending', '/lending', HandCoins],
  report: ['Report', '/report', ChartColumn],
  health: ['Health', '/health', HeartPulse],
  family: ['Family', '/family', Users],
  habits: ['Habits', '/habits', Flame],
  reminders: ['Reminders', '/reminders', AlarmClock],
  pace: ['Forecast', '/predictions', Brain],
  review: ['Review', '/review', ScanLine],
  chat: ['Ask Viya', '/chat', MessageCircle]
}
const choices = Object.keys(destinations)

export default function HomeTools() {
  const nav = useNavigate()
  const { pins, setPins } = useApp()
  const saved = validPins(pins, choices)
  const [draft, edit] = useState(null)
  const [expanded, expand] = useState(false)
  function toggle(id) {
    edit(draft.includes(id) ? draft.filter(item => item !== id) : [...draft, id])
  }
  return <section aria-label={tr('Quick Actions')} className="home-tools">
    <header>
      <h2>{tr('Quick Actions')}</h2>
      {draft ? <button onClick={() => edit(null)}>{tr('Cancel')}</button> :
        <button onClick={() => edit(saved)}>{tr('Customize')}</button>}
    </header>
    {draft && <p role="status">Choose four in display order. Tap a selected shortcut to remove it. ({draft.length}/4)</p>}
    <div className="tools-grid">
      {(draft || expanded ? choices : saved).map(id => {
        const [label, path, Icon] = destinations[id]
        const picked = draft?.includes(id)
        return <button key={id} aria-pressed={draft ? picked : undefined}
          disabled={draft?.length === 4 && !picked}
          onClick={() => draft ? toggle(id) : nav(path)}>
          {picked && <small>{draft.indexOf(id) + 1}</small>}
          <Icon size={21} aria-hidden="true"/><span>{tr(label)}</span>
        </button>
      })}
    </div>
    <footer>
      {draft ? <>
        <button onClick={() => edit(defaultPins)}>{tr('Reset')}</button>
        <button disabled={draft.length !== 4} onClick={() => { setPins(draft); edit(null); expand(false) }}>{tr('Save')}</button>
      </> : <button aria-expanded={expanded} onClick={() => expand(!expanded)}>{tr(expanded ? 'Show less' : 'All tools')}</button>}
    </footer>
  </section>
}
