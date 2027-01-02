import { sectionFor } from '../lib/presentation'
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom'
import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import { Home, AlarmClock, Wallet, Flame, User, Bell, Search, MessageCircle, ChartPie, Target, Settings, Plus, TrendingUp } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { useNotificationStore } from '../stores'
import { useHaptics } from '../hooks/useHaptics'
import { t, getLang, tr } from '../lib/i18n'

function getNavItems() {
  return [
    { to: '/', icon: Home, label: t('home'), end: true },
    { to: '/goals', icon: Target, label: 'Goals' },
    { to: '/expenses?add=1', icon: Plus, label: 'Add' },
    { to: '/portfolio', icon: TrendingUp, label: 'Portfolio' },
    { to: '/reminders', icon: AlarmClock, label: 'Alerts' },
  ]
}

function AnimatedTabBar() {
  const location = useLocation()
  const haptics = useHaptics()
  const navItems = getNavItems()

  const extras = [
    { to:'/chat', label:'Ask Viya', icon:MessageCircle },
    { to:'/insights', label:'Insights', icon:ChartPie },
    { to:'/wealth', label:'Wealth', icon:Wallet },
    { to:'/habits', label:'Habits', icon:Flame },
    { to:'/profile', label:t('profile'), icon:User },
    { to:'/settings', label:'Settings', icon:Settings }
  ]
  const active = sectionFor(location.pathname)
  return (
    <nav className="bottom-nav" aria-label="Viya">
      <NavLink className="rail-brand" to="/"><img src="/logo-192.png?v=510" alt=""/> Viya</NavLink>
      {[...navItems, ...extras].map((item, index) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={({ isActive }) => ['nav-item', index >= navItems.length ? 'rail-only' : index === 2 ? 'nav-add' : '',
            isActive ? 'active' : active === item.to ? 'parent-active' : ''].join(' ')}
          onClick={() => haptics.light()}
        >
          <motion.div whileTap={{ scale: 0.85 }} transition={{ duration: 0.1 }}>
            <item.icon size={22} className="nav-icon" />
          </motion.div>
          <span className="nav-label">{tr(item.label)}</span>
        </NavLink>
      ))}
    </nav>
  )
}

export default function Layout() {
  const reduced = useReducedMotion()
  const [lang,language]=useState(getLang)
  useEffect(()=>{
    document.documentElement.lang=lang
    const changed=()=>language(getLang())
    window.addEventListener('viya:language',changed)
    return ()=>window.removeEventListener('viya:language',changed)
  },[lang])
  const nav = useNavigate()
  const location = useLocation()
  const unread = useNotificationStore(s => s.unreadCount)
  const mainRef = useRef(null)
  const [scrolled, setScrolled] = useState(false)
  useLayoutEffect(()=>{
    if(mainRef.current)mainRef.current.scrollTop=0
    setScrolled(false)
  },[location.pathname])

  useEffect(() => {
    const el = mainRef.current
    if (!el) return
    const handler = () => setScrolled(el.scrollTop > 32)
    el.addEventListener('scroll', handler, { passive: true })
    return () => el.removeEventListener('scroll', handler)
  }, [])

  return (
    <div data-home={location.pathname === "/"} className={location.pathname === '/chat' ? 'app-shell chat-open' : 'app-shell'}>
      {location.pathname!=="/chat"&&<header className={`app-header${scrolled ? ' scrolled' : ''}`} role="banner">
        <motion.button type="button" aria-label={t('home')}
          style={{ background: 'none', border: 0, display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}
          onClick={() => nav('/')}
          whileTap={{ scale: 0.97 }}
        >
          <img src="/logo-192.png?v=510" alt="Viya" className="app-header-logo" />
          <span className="app-header-title">Viya</span>
        </motion.button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <motion.button
            whileTap={{ scale: 0.9 }}
            className="btn-ghost"
            style={{ width: 40, height: 40, padding: 0, borderRadius: '50%' }}
            onClick={() => nav('/search')}
            aria-label="Search"
          >
            <Search size={20} />
          </motion.button>
          <motion.button
            whileTap={{ scale: 0.9 }}
            className="btn-ghost"
            style={{ width: 40, height: 40, padding: 0, borderRadius: '50%', position: 'relative' }}
            onClick={() => nav('/notifications')}
            aria-label="Notifications"
          >
            <Bell size={20} />
            {unread > 0 && (
              <motion.span
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                className="badge"
                style={{ position: 'absolute', top: 4, right: 4, minWidth: 16, height: 16, fontSize: 9 }}
              >
                {unread > 9 ? '9+' : unread}
              </motion.span>
            )}
          </motion.button>
          <button className="profile-link" aria-label={t('profile')} onClick={() => nav('/profile')}><User size={19}/></button>
        </div>
      </header>}

      <main className="app-main" ref={mainRef} id="main-content" role="main">
          <motion.div
            key={location.pathname+'-'+lang}
            initial={reduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            style={{ width: '100%', minHeight: '100%' }}
          >
            <Outlet />
          </motion.div>
      </main>

      <AnimatedTabBar />
    </div>
  )
}
