// Settings — Full settings hub with toggles
import Appearance from '../components/Appearance'
import { version } from '../../package.json'
import { motion } from 'framer-motion'
import { Bell, Moon, Shield, Smartphone, Mail, MessageCircle, Globe, Trash2, LogOut, ChevronRight, Volume2, Crown, Gift, BellRing, ArrowLeft } from 'lucide-react'
import PageTransition from '../components/PageTransition'
import { useApp } from '../lib/store'
import { useNavigate } from 'react-router-dom'
function SettingsLink({ label, desc, icon: Icon, onClick, danger }) {
  return (
    <motion.button type="button" whileTap={{ scale: 0.98 }} onClick={onClick}
      style={{ width: '100%', background: 'none', border: 0, textAlign: 'left', display: 'flex', alignItems: 'center', gap: 12, padding: '14px 0', cursor: 'pointer', borderBottom: '1px solid var(--border-light)' }}>
      <div style={{ width: 36, height: 36, borderRadius: 10, background: danger ? '#F4433618' : 'var(--bg-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Icon size={18} color={danger ? '#F44336' : 'var(--text-secondary)'} />
      </div>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: danger ? '#F44336' : 'var(--text-primary)' }}>{label}</div>
        {desc && <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{desc}</div>}
      </div>
      <ChevronRight size={16} color="var(--text-tertiary)" />
    </motion.button>
  )
}

export default function Settings() {
  const { logout } = useApp()
  const nav = useNavigate()
  return (
    <PageTransition>
      <div className="page" style={{ paddingTop: 8, paddingBottom: 100 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
          <button className="back-btn" onClick={() => nav(-1)}><ArrowLeft size={20}/></button>
          <div>
            <h1 style={{ fontFamily: "'Sora',sans-serif", fontWeight: 700, fontSize: 24 }}>Settings</h1>
            <p className="body-s text-secondary">Customize your Viya ⚙️</p>
          </div>
        </div>

        {/* Premium & Growth */}
        <div className="card" style={{ padding: '4px 16px', marginBottom: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-tertiary)', padding: '12px 0 4px', textTransform: 'uppercase', letterSpacing: 0.5 }}>Plans and sharing</div>
          <SettingsLink label="Plans and pricing" desc="See what’s free and vote on Viya Plus" icon={Crown} onClick={() => nav('/premium')} />
          <SettingsLink label="Invite Friends" desc="Share the free Viya demo" icon={Gift} onClick={() => nav('/referral')} />
        </div>

        {/* Notifications */}
        <div className="card" style={{ padding: '4px 16px', marginBottom: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-tertiary)', padding: '12px 0 4px', textTransform: 'uppercase', letterSpacing: 0.5 }}>Notifications</div>
          <SettingsLink label="Daily check-in" desc="Optional Android reminder" icon={BellRing} onClick={() => nav('/notification-settings')} />
          <SettingsLink label="Android testing" desc="Join or leave the tester list" icon={Smartphone} onClick={() => nav('/android-beta')} />
        </div>

        {/* Appearance */}
        <div className="card" style={{ padding: '4px 16px', marginBottom: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-tertiary)', padding: '12px 0 4px', textTransform: 'uppercase', letterSpacing: 0.5 }}>Appearance</div>
          <Appearance/>
        </div>

        {/* About & Legal */}
        <div className="card" style={{ padding: '4px 16px', marginBottom: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-tertiary)', padding: '12px 0 4px', textTransform: 'uppercase', letterSpacing: 0.5 }}>About</div>
          <SettingsLink label="Privacy Policy" icon={Shield} onClick={() => nav('/privacy')} />
          <SettingsLink label="Terms of Service" icon={Globe} onClick={() => nav('/terms')} />
          <SettingsLink label="Help & Support" icon={MessageCircle} onClick={() => nav('/help')} />
        </div>

        {/* Danger Zone */}
        <div className="card" style={{ padding: '4px 16px' }}>
          <SettingsLink label="Delete Account" desc="Permanently delete all data" icon={Trash2} onClick={() => nav('/delete-account')} danger />
          <SettingsLink label="Log Out" icon={LogOut} onClick={() => { logout(); nav('/auth') }} danger />
        </div>

        <div style={{ textAlign: 'center', padding: '24px 0', fontSize: 12, color: 'var(--text-tertiary)' }}>
          Viya {version} · Made with ❤️ in India
        </div>
      </div>
    </PageTransition>
  )
}
