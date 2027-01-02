import { native } from './lib/platform'
import { api } from './lib/supabase'
import { useState, useEffect, lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AppProvider, useApp } from './lib/store'
import { ToastProvider } from './components/Toast'
import Layout from './components/Layout'

import { HomeSkeleton } from './components/SkeletonLoader'
import OfflineBanner from './components/OfflineBanner'
import './index.css'

// Core pages
const Beta = lazy(() => import('./pages/AndroidBeta'))
const DeletionInfo = lazy(() => import('./pages/DeletionInfo'))
const Landing = lazy(() => import('./pages/Landing'))
const Auth = lazy(() => import('./pages/Auth'))
const Home = lazy(() => import('./pages/Home'))
const Onboarding = lazy(() => import('./pages/Onboarding'))

// Money
const Expenses = lazy(() => import('./pages/Expenses'))
const Budget = lazy(() => import('./pages/Budget'))
const Goals = lazy(() => import('./pages/Goals'))
const Bills = lazy(() => import('./pages/Bills'))
const Wealth = lazy(() => import('./pages/Wealth'))
const Report = lazy(() => import('./pages/Report'))
const Subscriptions = lazy(() => import('./pages/Subscriptions'))
const Splits = lazy(() => import('./pages/Splits'))
const Lending = lazy(() => import('./pages/Lending'))
const BankConnect = lazy(() => import('./pages/BankConnect'))
const PortfolioDashboard = lazy(() => import('./pages/PortfolioDashboard'))

// Life
const Habits = lazy(() => import('./pages/Habits'))
const Health = lazy(() => import('./pages/Health'))
const CalendarScreen = lazy(() => import('./pages/CalendarScreen'))
const Reminders = lazy(() => import('./pages/Reminders'))
const Journal = lazy(() => import('./pages/Journal'))
const Medicine = lazy(() => import('./pages/Medicine'))
const SleepTracker = lazy(() => import('./pages/SleepTracker'))
const Meals = lazy(() => import('./pages/Meals'))

// Intelligence
const Chat = lazy(() => import('./pages/Chat'))
const EmailIntelligence = lazy(() => import('./pages/EmailIntelligence'))
const Insights = lazy(() => import('./pages/Insights'))
const Predictions = lazy(() => import('./pages/Predictions'))

// Social
const Friends = lazy(() => import('./pages/Friends'))
const Family = lazy(() => import('./pages/Family'))
const Community = lazy(() => import('./pages/Community'))

// Profile & Settings
const Profile = lazy(() => import('./pages/Profile'))
const Settings = lazy(() => import('./pages/Settings'))
const Rewards = lazy(() => import('./pages/Rewards'))
const Leaderboard = lazy(() => import('./pages/Leaderboard'))
const Challenges = lazy(() => import('./pages/Challenges'))
const PremiumUpgrade = lazy(() => import('./pages/PremiumUpgrade'))
const NotificationSettings = lazy(() => import('./pages/NotificationSettings'))
const ReferralProgram = lazy(() => import('./pages/ReferralProgram'))
const WeeklyReport = lazy(() => import('./pages/WeeklyReport'))
const MorningBrief = lazy(() => import('./pages/MorningBrief'))
const DeleteAccount = lazy(() => import('./pages/DeleteAccount'))

// Utility
const Search = lazy(() => import('./pages/Search'))
const Notifications = lazy(() => import('./pages/Notifications'))
const Review = lazy(() => import('./pages/Review'))
const Privacy = lazy(() => import('./pages/Privacy'))
const Help = lazy(() => import('./pages/Help'))
const Terms = lazy(() => import('./pages/Terms'))

function PageLoader() {
  return <div className="page"><HomeSkeleton /></div>
}

function AuthEntry() {
  // On a successful sign-in Auth chooses the next page. A second redirect here
  // would override onboarding while the lazy chunk loads.
  const { isLoggedIn } = useApp()
  const [alreadySignedIn] = useState(isLoggedIn)
  const next=new URLSearchParams(location.search).get('next')
  const target=next==='challenge'?'/challenges':next==='beta'?'/android-beta':next==='delete'?'/delete-account':'/'
  return alreadySignedIn ? <Navigate to={target} replace /> : <Auth />
}

function Protected({ children }) {
  const { isLoggedIn } = useApp()
  return isLoggedIn ? children : <Navigate to="/auth" />
}

// Root path is public: logged-out visitors see the marketing page (also
// what Google's OAuth verification crawls), logged-in visitors see the app.
// Every other nested route under "/" still only renders once Layout does,
// so they stay equivalently gated without needing a Protected wrapper each.
function RootRoute() {
  const { isLoggedIn } = useApp()
  if (isLoggedIn) return <Layout />
  const installed = native || window.matchMedia('(display-mode: standalone)').matches || navigator.standalone
  return installed ? <Navigate to={'/auth' + location.search} replace /> : <Landing />
}

function AppContent() {
  const { isLoggedIn, logout, login, token } = useApp()
  const [status, setStatus] = useState(() => isLoggedIn ? 'checking' : 'ready')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const expire = () => { logout(); setStatus('ready') }
    const sync = e => { if (e.key === 'mv_token' && e.newValue !== token) window.location.reload() }
    window.addEventListener('viya:expired', expire)
    window.addEventListener('storage', sync)
    let active = true
    if (isLoggedIn && status === 'checking') {
      if (!token || token !== localStorage.getItem('mv_token')) expire()
      else api.verifySession().then(({user}) => {
        if (active) { login(user.phone, token, user); setStatus('ready') }
      }).catch(() => { if (active && localStorage.getItem('mv_token')) setStatus('offline') })
    }
    return () => {
      active = false
      window.removeEventListener('viya:expired', expire)
      window.removeEventListener('storage', sync)
    }
  }, [attempt, token, isLoggedIn, status, logout, login])
  if (status === 'checking') return <PageLoader />
  if (status === 'offline') return <main className="page" role="alert">
    <p>We couldn’t verify your session. Check your connection and retry.</p>
    <button className="btn-primary" onClick={() => { setAttempt(n => n + 1); setStatus('checking') }}>Retry</button>
    <button className="btn-secondary" onClick={() => { logout(); setStatus('ready') }}>Sign out</button>
  </main>

  return (
    <>
      <a href="#main-content" className="skip-to-content">Skip to main content</a>
      <OfflineBanner />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/auth" element={<AuthEntry />} />
          <Route path="/android-beta" element={<Beta />} />
          <Route path="/account-deletion" element={<DeletionInfo />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/help" element={<Help />} />
          <Route path="/onboarding" element={<Protected><Onboarding /></Protected>} />
          <Route path="/" element={<RootRoute />}>
            <Route index element={<Home />} />
            {/* Money */}
            <Route path="expenses" element={<Expenses />} />
            <Route path="budget" element={<Budget />} />
            <Route path="goals" element={<Goals />} />
            <Route path="bills" element={<Bills />} />
            <Route path="wealth" element={<Wealth />} />
            <Route path="report" element={<Report />} />
            <Route path="subscriptions" element={<Subscriptions />} />
            <Route path="splits" element={<Splits />} />
            <Route path="lending" element={<Lending />} />
            <Route path="bank-connect" element={<BankConnect />} />
            <Route path="portfolio" element={<PortfolioDashboard />} />
            {/* Life */}
            <Route path="habits" element={<Habits />} />
            <Route path="health" element={<Health />} />
            <Route path="calendar" element={<CalendarScreen />} />
            <Route path="reminders" element={<Reminders />} />
            <Route path="journal" element={<Journal />} />
            <Route path="medicine" element={<Medicine />} />
            <Route path="sleep" element={<SleepTracker />} />
            <Route path="meals" element={<Meals />} />
            {/* Intelligence */}
            <Route path="chat" element={<Chat />} />
            <Route path="email" element={<EmailIntelligence />} />
            <Route path="insights" element={<Insights />} />
            <Route path="predictions" element={<Predictions />} />
            {/* Social */}
            <Route path="friends" element={<Friends />} />
            <Route path="family" element={<Family />} />
            <Route path="challenges" element={<Challenges />} />
            <Route path="community" element={<Community />} />
            {/* Profile & Settings */}
            <Route path="profile" element={<Profile />} />
            <Route path="settings" element={<Settings />} />
            <Route path="rewards" element={<Rewards />} />
            <Route path="leaderboard" element={<Leaderboard />} />
            <Route path="premium" element={<PremiumUpgrade />} />
            <Route path="notification-settings" element={<NotificationSettings />} />
            <Route path="referral" element={<ReferralProgram />} />
            <Route path="weekly-report" element={<WeeklyReport />} />
            <Route path="morning-brief" element={<MorningBrief />} />
            <Route path="review" element={<Review />} />
            <Route path="search" element={<Search />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="delete-account" element={<DeleteAccount />} />
          </Route>
          <Route path="*" element={<main className="page"><h1>Page unavailable</h1><a href="/">Return to Viya</a></main>} />
        </Routes>
      </Suspense>
    </>
  )
}

export default function App() {
  return (
    <AppProvider>
      <ToastProvider>
        <BrowserRouter>
          <AppContent />
        </BrowserRouter>
      </ToastProvider>
    </AppProvider>
  )
}
