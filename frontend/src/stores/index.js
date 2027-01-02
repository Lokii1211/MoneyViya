import { cancelDaily } from '../lib/dailyReminder'
import { totals } from '../lib/account'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export const useUserStore = create(persist((set, get) => ({
  user: null, phone: '', token: '', isLoggedIn: false,
  theme: 'dark', accent: 'Obsidian Amber', pins: null, language: 'en', persona: '',
  onboardingCompleted: false, isPremium: false,

  login: (phone, token, user) => {
    const clean = phone.replace(/[+\s]/g, '').replace(/^91(?=\d{10}$)/, '').slice(-10)
    localStorage.setItem('mv_phone', clean)
    localStorage.setItem('mv_token', token)
    localStorage.removeItem('mv_user')
    set({ phone: clean, token, user, isLoggedIn: true })
  },
  logout: () => {
    cancelDaily().catch(()=>{})
    for (const k of Object.keys(localStorage)) {
      if ((k.startsWith('mv_') && k!=='mv_lang') || k === 'viya-finance' || k === 'viya_sms_retry_queue') localStorage.removeItem(k)
    }
    useFinanceStore.setState(useFinanceStore.getInitialState(), true)
    useChatStore.getState().clearChat()
    useNotificationStore.setState(useNotificationStore.getInitialState(), true)
    localStorage.removeItem('mv_token')
    localStorage.removeItem('mv_user')
    set({ user: null, phone: '', token: '', isLoggedIn: false, isPremium: false, persona: '', onboardingCompleted: false })
  },
  setUser: (user) => set(s => ({ user: typeof user === 'function' ? user(s.user) : user })),
  setTheme: theme => set({theme}),
  setAccent: accent => set({accent}),
  setPins: pins => set({pins}),
  setLanguage: (l) => set({ language: l }),
  setPersona: (p) => set({ persona: p }),
  completeOnboarding: () => set({ onboardingCompleted: true }),
}), { name: 'viya-user', merge: (saved, current) => ({
  ...current, ...saved,
  accent: saved?.accent || (saved?.theme === 'light' ? 'Frosted Aurora' : current.accent)
}), partialize: ({theme,accent,pins,language,phone,token,isLoggedIn}) => ({theme,accent,pins,language,phone,token,isLoggedIn}) }))

export const useFinanceStore = create((set, get) => ({
  transactions: [], goals: [], monthlyIncome: 0, monthlyExpenses: 0, dailyBudget: 0,
  setTransactions: (t) => set({ transactions: t }),
  addTransaction: (t) => set(s => ({ transactions: [t, ...s.transactions] })),
  removeTransaction: (id) => set(s => ({ transactions: s.transactions.filter(t => t.id !== id) })),
  setGoals: (g) => set({ goals: g }),
  addGoal: (g) => set(s => ({ goals: [g, ...s.goals] })),
  updateGoal: (id, data) => set(s => ({ goals: s.goals.map(g => g.id === id ? { ...g, ...data } : g) })),
  removeGoal: (id) => set(s => ({ goals: s.goals.filter(g => g.id !== id) })),
  setMonthlyIncome: (v) => set({ monthlyIncome: v }),
  setMonthlyExpenses: (v) => set({ monthlyExpenses: v }),
  getTodaySpent: () => totals(get().transactions).todaySpent,
  getMonthSpent: () => totals(get().transactions).expense,
}))

export const useChatStore = create((set) => ({
  messages: [], isTyping: false,
  setMessages: (m) => set({ messages: m }),
  addMessage: (m) => set(s => ({ messages: [...s.messages, m] })),
  setTyping: (v) => set({ isTyping: v }),
  clearChat: () => set({ messages: [] }),
}))

export const useNotificationStore = create((set) => ({
  notifications: [], unreadCount: 0,
  setNotifications: (n) => set({ notifications: n, unreadCount: n.filter(x => !x.is_read).length }),
  markRead: (id) => set(s => ({
    notifications: s.notifications.map(n => n.id === id ? { ...n, is_read: true } : n),
    unreadCount: Math.max(0, s.unreadCount - 1),
  })),
  clearAll: () => set({ notifications: [], unreadCount: 0 }),
}))
