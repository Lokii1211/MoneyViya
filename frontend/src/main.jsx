import { native } from './lib/platform'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import './presentation.css'
import './studio.css'

// Retire deprecated on-device caches, including the old SMS import retry queue.
try {
  for (const key of ['viya-finance','viya_sms_retry_queue','mv_user']) localStorage.removeItem(key)
} catch { /* The browser may prevent storage access. */ }
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if (!native && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}
