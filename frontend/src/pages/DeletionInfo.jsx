import { Link } from 'react-router-dom'
import { useApp } from '../lib/store'
import { useDocumentMeta } from '../lib/useDocumentMeta'

export default function DeletionInfo() {
  const { isLoggedIn } = useApp()
  useDocumentMeta({title:'Delete your Viya account and data',description:'Sign in on the web and request deletion of your Viya profile and associated records.',path:'/account-deletion'})
  return <main style={{maxWidth:620,margin:'auto',padding:'32px 20px',lineHeight:1.7,color:'var(--text)'}}>
    <Link to="/" style={{color:'inherit'}}>← Viya</Link>
    <h1 style={{lineHeight:1.2,marginBlock:20}}>Delete your Viya account</h1>
    <p>You can do this from a web browser, even after uninstalling the app. Sign in with your phone number and password. In Settings, choose Delete Account. Review the warning and enter your current password and DELETE to confirm.</p>
    <p style={{marginBlock:20}}>This permanently removes your active account, transactions, goals, check-ins, tester email, preferences and associated personal entries. Download any monthly CSVs you need first. Copies you downloaded or shared stay on those devices. An organisation owner needs to transfer ownership first.</p>
    <Link className="btn-primary" to={isLoggedIn?'/delete-account':'/auth?next=delete'}>{isLoggedIn?'Review account deletion':'Sign in to request deletion'}</Link>
    <p style={{marginBlock:20}}>Wait for confirmation. If you cannot sign in or see an error, contact <Link to="/help">Viya support</Link> for identity verification. Never send passwords or verification codes.</p>
    <Link to="/privacy">Privacy</Link>
  </main>
}
