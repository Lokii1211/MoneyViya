import { useState } from 'react'
import { Link } from 'react-router-dom'

export default function ReferralProgram() {
  const url = 'https://heyviya.vercel.app/?utm_source=friend&utm_medium=share&utm_campaign=sample_day#demo'
  const [message, setMessage] = useState('')
  async function copy() {
    try { await navigator.clipboard.writeText(url); setMessage('Link copied') }
    catch { setMessage('Select and copy the link above.') }
  }
  return <main className="page page-padded" style={{maxWidth:560,margin:'auto'}}>
    <Link to="/settings">Back to settings</Link>
    <h1 style={{marginBlock:20}}>Share Viya</h1>
    <section className="card">
      <h2>Give a friend a sample day</h2>
      <p style={{marginBlock:14}}>Try tracking tea, lunch and travel from a ₹500 daily budget. Your friend can use the demo without an account. The link contains no personal transactions.</p>
      <input aria-label="Demo link" className="form-input" value={url} onFocus={e => e.target.select()} readOnly/>
      <button style={{marginBlock:14}} className="btn-primary" onClick={copy}>Copy demo link</button>
      <p role="status">{message}</p>
    </section>
  </main>
}
