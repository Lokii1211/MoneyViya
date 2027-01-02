import {streakDays} from './checkin'
import { viyaFetch } from '../lib/platform'
import { ledgerDate, cleanPhone, sessionHeaders, monthWindow, validAmount } from './account'

const phoneFilter = phone => 'phone=eq.' + cleanPhone(phone)

async function call(payload, authenticated = true) {
  const response = await viyaFetch('/api/auth', {
    method: 'POST',
    headers: authenticated ? sessionHeaders() : { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (authenticated && response.status === 401) window.dispatchEvent(new Event('viya:expired'))
  const body = await response.json()
  if (!response.ok || !body.ok) throw new Error(body.error || 'Request failed. Please try again.')
  return body
}

async function rows(table, op, params = '', data, requestId) {
  return (await call({ action: 'data', table, op, params, data, requestId })).rows
}
const query = (table, params) => rows(table, 'GET', params).catch(() => [])
const insert = (table, data, requestId) => rows(table, 'POST', '', data, requestId).then(r => r[0]).catch(() => null)
const update = (table, params, data) => rows(table, 'PATCH', params, data).then(r => r[0] ?? null).catch(() => null)
const remove = (table, params) => rows(table, 'DELETE', params).then(r => r.length > 0).catch(() => false)
const upsert = (table, data) => rows(table, 'UPSERT', '', data).then(r => r[0]).catch(() => null)

async function signIn(action, phone, password, name, source) {
  try {
    const result = await call({ action, phone: cleanPhone(phone), password, name, source }, false)
    if (!result.token || !result.user) throw new Error('Please try signing in again.')
    return { ...result, success: true }
  } catch (e) { return { success: false, message: e.message } }
}

export const api = {
  async searchRecords(phone) {
    const owner = phoneFilter(phone)
    return Promise.all([
      rows('transactions', 'GET', owner + '&order=created_at.desc&limit=200'),
      rows('goals', 'GET', owner + '&status=eq.active&select=*&order=created_at.desc'),
      rows('habits', 'GET', owner + '&select=*&order=created_at.asc'),
    ])
  },
  login: (phone, password) => signIn('login', phone, password),
  register: (phone, password, name, source) => signIn('register', phone, password, name, source),
  home: () => call({action:'home'}).then(r=>r.dashboard),
  getGoalHistory: phone => rows('goals','GET',phoneFilter(phone)+'&order=created_at.desc'),
  routine: (task='read',value,consent=false) => call({action:'routine',task,value,consent}).then(r=>r.state),
  vote: choice => call({action:'plan_vote',choice}),
  verifySession: () => call({ action: 'verify_session' }),
  async changePassword(phone, currentPassword, newPassword) {
    try {
      const { token } = await call({ action: 'change_password', currentPassword, newPassword })
      return { success: true, token }
    } catch (e) { return { success: false, message: e.message } }
  },
  async getUser(phone) {
    const users = await query('users', phoneFilter(phone))
    if (!users.length) return null
    return { ...users[0], recent_transactions: await this.getTransactions(phone, 100) }
  },
  updateUser: (phone, data) => update('users', phoneFilter(phone), data),
  async deleteAccount(phone, currentPassword) {
    // A partial client-side cascade can lose data. Require the atomic database operation.
    try { return { success: (await call({action: 'delete_account', currentPassword})).ok } }
    catch { return { success: false } }
  },
  async getTransactions(phone, limit = 50) {
    return query('transactions', phoneFilter(phone) + '&order=created_at.desc&limit=' + limit)
  },
  async monthTransactions(phone, now = new Date()) {
    return api.transactionRange(phone,...monthWindow(now))
  },
  async transactionRange(phone,start,end){
    if(!cleanPhone(phone)||!(Date.parse(start)<Date.parse(end)))throw Error('Invalid ledger period')
    const result = []
    for (let offset = 0; offset <= 100000; offset += 200) {
      const batch = await rows('transactions','GET', phoneFilter(phone) +
        '&created_at=gte.' + start + '&created_at=lt.' + end +
        '&order=created_at.desc,id.desc&limit=200&offset=' + offset)
      result.push(...batch)
      if (batch.length < 200) return result
    }
    throw new Error('Transaction limit reached')
  },
  addExpense(phone, amount, category, note, requestId) {
    return validAmount(amount) ? insert('transactions', { phone, type: 'expense', amount, category, description: note || '' }, requestId) : null
  },
  addIncome(phone, amount, category, note, requestId) {
    return validAmount(amount) ? insert('transactions', { phone, type: 'income', amount, category, description: note || category }, requestId) : null
  },
  deleteTransaction: id => remove('transactions', 'id=eq.' + id),

  async getGoals(phone) { return query('goals', `?${phoneFilter(phone)}&status=eq.active&select=*&order=created_at.desc`) },
  async addGoal(phone, name, icon, target, deadline, saved = 0) {
    if (!validAmount(target) || (saved !== 0 && !validAmount(saved)) || Number(saved) >= Number(target)) return null
    return insert('goals', { phone, name, icon: icon || '🎯', target_amount: target, deadline: deadline || null, current_amount: saved, status: 'active', priority: 'medium' })
  },
  correctGoal:(g,name,target_amount)=>update('goals','id=eq.'+g.id+'&status=eq.active&current_amount=eq.'+Number(g.current_amount),{name,target_amount}),
  async updateGoal(id, data) { return update('goals', `id=eq.${id}`, data) },
  async deleteGoal(id) { return remove('goals', `id=eq.${id}`) },
  async addToGoal(id, amount, snapshot) {
    if(!validAmount(amount))return null
    const goal=snapshot || (await query('goals','id=eq.'+id))[0]
    if (!goal || goal.status!=='active') return null
    const before=Math.round(Number(goal.current_amount)*100)
    const after=before+Math.round(Number(amount)*100)
    const target=Math.round(Number(goal.target_amount)*100)
    if(!Number.isSafeInteger(after) || after>target)return null
    return update('goals','id=eq.'+id+'&status=eq.active&current_amount=eq.'+before/100,
      {current_amount:after/100,status:after===target?'achieved':'active'})
  },

  async getHabits(phone) { return query('habits', `?${phoneFilter(phone)}&select=*&order=created_at.asc`) },
  async addHabit(phone, name, icon) {
    const existing = await query('habits', `?phone=eq.${phone}&name=eq.${encodeURIComponent(name.trim())}&select=id`)
    if (existing.length) return existing[0]
    return insert('habits', { phone, name: name.trim(), icon: icon || '✅', frequency: 'daily', current_streak: 0, longest_streak: 0 })
  },
  async deleteHabit(id) {
    await remove('habit_checkins', `habit_id=eq.${id}`)
    return remove('habits', `id=eq.${id}`)
  },

  async habitWindow(phone,start,end){
    const filter=phoneFilter(phone)
    const [habits,checkins]=await Promise.all([
      rows('habits','GET',filter+'&order=created_at.asc'),
      rows('habit_checkins','GET',filter+'&checked_date=gte.'+start+'&checked_date=lte.'+end+'&order=checked_date.asc,id.asc&limit=1000')
    ])
    if(checkins.length===1000)throw Error('Check-in limit reached')
    return {habits,checkins}
  },
  async getCheckins(phone, date) {
    const d = date || ledgerDate(new Date())
    return query('habit_checkins', `?${phoneFilter(phone)}&checked_date=eq.${d}&select=*`)
  },
  async checkinHabit(habitId, phone) {
    const today = ledgerDate(new Date())
    try{
      const where='habit_id=eq.'+habitId+'&checked_date=eq.'+today
      const existing=await rows('habit_checkins','GET',where)
      const checked=!existing.length
      const result=checked?await insert('habit_checkins',{habit_id:habitId,phone,checked_date:today,status:'done'}):await remove('habit_checkins',where)
      if(!result)return null
      const [entries,habit]=await Promise.all([
        rows('habit_checkins','GET','habit_id=eq.'+habitId+'&select=checked_date&order=checked_date.desc&limit=1000'),
        rows('habits','GET','id=eq.'+habitId)
      ])
      if(!habit[0])return null
      const streak=streakDays(entries)
      const saved=await update('habits','id=eq.'+habitId,{current_streak:streak,longest_streak:Math.max(streak,habit[0].longest_streak||0),last_completed:entries[0]?.checked_date||null})
      return saved?{checked,streak}:null
    }catch{return null}
  },

  async getNotifications(phone) { return query('notifications', `?${phoneFilter(phone)}&select=*&order=created_at.desc&limit=20`) },
  async markNotifRead(id) { return update('notifications', `id=eq.${id}`, { is_read: true }) },
  async clearNotifications(phone) { return remove('notifications', `phone=eq.${phone}`) },
  async addNotification(phone, message, type = 'general') {
    return insert('notifications', { phone, title: message, description: message, type, is_read: false })
  },

  async chat(phone, message, history = [], documentMode=false) {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 25000)
    try {
      const r = await viyaFetch('/api/chat', {
        method: 'POST',
        headers: sessionHeaders(),
        body: JSON.stringify({ phone, message, documentMode, reviewMoney:true, history: history.slice(-8) }),
        signal: controller.signal,
      })
      clearTimeout(timeout)
      if (r.ok) {
        const data = await r.json()
        return { reply: data.reply || "I couldn't process that. Try again!", actions_executed: data.actions_executed || [] }
      }
      return { reply: `Something went wrong (${r.status}). Please try again.`, actions_executed: [] }
    } catch (e) {
      clearTimeout(timeout)
      if (e.name === 'AbortError') return { reply: "That took too long to answer — try a shorter message or ask again.", actions_executed: [] }
      return { reply: "I'm having connection issues. Please try again!", actions_executed: [] }
    }
  },
  async getChatHistory(phone, limit = 30) {
    return query('chat_history', `?${phoneFilter(phone)}&select=*&order=created_at.desc&limit=${limit}`)
  },

  async getReminders(phone) { return query('reminders', `?${phoneFilter(phone)}&select=*&order=created_at.desc&limit=20`) },
  async getUserReminders(phone) { return rows('user_reminders','GET', `?phone=eq.${phone}&select=*&order=time.asc`) },
  async createUserReminder(data) { return insert('user_reminders', data) },
  async updateUserReminder(id, data) { return update('user_reminders', `id=eq.${id}`, data) },
  async deleteUserReminder(id) { return remove('user_reminders', `id=eq.${id}`) },

  async getFamilyConnections(phone) { return rows('family_connections','GET', `?owner_phone=eq.${phone}&select=*&order=created_at.desc`) },
  async getFamilyInvitesReceived(phone) { return rows('family_connections','GET', `?member_phone=eq.${phone}&select=*&order=created_at.desc`) },
  async sendFamilyInvite(ownerPhone, memberPhone, relation) { return insert('family_connections', { owner_phone: ownerPhone, member_phone: memberPhone, relation, connection_type:'family', status: 'pending' }) },
  async respondFamilyInvite(id, status) { return update('family_connections', `id=eq.${id}`, { status }) },
  async removeFamilyConnection(id) { return remove('family_connections', `id=eq.${id}`) },
  async sendFriendRequest(ownerPhone, memberPhone) { return insert('family_connections', { owner_phone: ownerPhone, member_phone: memberPhone, relation: 'Friend', connection_type: 'friend', status: 'pending' }) },

  async getHealthLog(phone, date) {
    const d = date || ledgerDate(new Date())
    const logs = await query('health_logs', `?${phoneFilter(phone)}&log_date=eq.${d}&select=*`)
    return logs[0] || null
  },
  async upsertHealthLog(phone, data) { return upsert('health_logs', { phone, log_date: ledgerDate(new Date()), ...data }, 'phone,log_date') },
  async getHealthHistory(phone, days = 30) {
    const since = ledgerDate(new Date(Date.now() - (days-1)*86400000))
    return query('health_logs', `?${phoneFilter(phone)}&log_date=gte.${since}&select=*&order=log_date.desc`)
  },

  async getMeals(phone, date) {
    const d = date || ledgerDate(new Date())
    return query('meals', `?${phoneFilter(phone)}&meal_date=eq.${d}&select=*&order=created_at.asc`)
  },
  async addMeal(phone, data) { return insert('meals', { phone, meal_date: ledgerDate(new Date()), ...data }) },
  async deleteMeal(id) { return remove('meals', `id=eq.${id}`) },

  async getMedicines(phone) { return query('medicines', `?${phoneFilter(phone)}&active=eq.true&select=*&order=time.asc`) },
  async addMedicine(phone, data) { return insert('medicines', { phone, ...data }) },
  async deleteMedicine(id) { return remove('medicines', `id=eq.${id}`) },
  async getMedicineCheckins(phone, date) {
    const d = date || ledgerDate(new Date())
    return query('medicine_checkins', `?${phoneFilter(phone)}&checked_date=eq.${d}&select=*`)
  },
  async checkinMedicine(medicineId, phone) {
    const today = ledgerDate(new Date())
    return upsert('medicine_checkins', { medicine_id: medicineId, phone, checked_date: today, taken: true }, 'medicine_id,checked_date')
  },

  async billLedger(phone) {
    const result=[]
    for(let offset=0;offset<=100000;offset+=200){
      const batch=await rows('bills_and_dues','GET',phoneFilter(phone)+'&order=due_date.asc,id.asc&limit=200&offset='+offset)
      result.push(...batch)
      if(batch.length<200)return result
    }
    throw Error('Bill limit reached')
  },
  advanceBill: (bill,date)=>update('bills_and_dues','id=eq.'+bill.id+'&status=eq.'+bill.status+'&due_date=eq.'+bill.due_date,
    {status:'pending',due_date:date,last_paid_at:new Date().toISOString()}),
  async getBills(phone) { return query('bills_and_dues', `?${phoneFilter(phone)}&select=*&order=due_date.asc`) },
  async addBill(phone, data) { return insert('bills_and_dues', { phone, ...data }) },
  async updateBill(id, data) { return update('bills_and_dues', `id=eq.${id}`, data) },
  deleteBill: (id,due)=>remove('bills_and_dues','id=eq.'+id+(due?'&due_date=eq.'+due:'')),
  async markBillPaid(id) { return update('bills_and_dues', `id=eq.${id}`, { status: 'paid', last_paid_at: new Date().toISOString() }) },

  async investmentSnapshot(phone) {
    return rows('investments','GET',phoneFilter(phone)+'&select=*&order=created_at.desc')
  },
  async getInvestments(phone) { return query('investments', `?${phoneFilter(phone)}&select=*&order=created_at.desc`) },
  async addInvestment(phone, data) { return insert('investments', { phone, ...data }) },
  async updateInvestment(id, data) { return update('investments', `id=eq.${id}`, data) },
  async deleteInvestment(id) { return remove('investments', `id=eq.${id}`) },

  async getEmails(phone, limit = 20) { return query('emails', `?${phoneFilter(phone)}&select=*&order=received_at.desc&limit=${limit}`) },
  async getActionEmails(phone) { return query('emails', `?${phoneFilter(phone)}&action_required=eq.true&is_handled=eq.false&select=*&order=received_at.desc`) },
  async markEmailHandled(id) { return update('emails', `id=eq.${id}`, { is_handled: true }) },

  async getCalendarEvents(phone, date) {
    const d = date || ledgerDate(new Date())
    return query('calendar_events', `?${phoneFilter(phone)}&event_date=eq.${d}&select=*&order=start_time.asc`)
  },
  async getUpcomingEvents(phone, days = 7) {
    const today = ledgerDate(new Date())
    const end = new Date(Date.now() + days * 86400000).toISOString().split('T')[0]
    return query('calendar_events', `?${phoneFilter(phone)}&event_date=gte.${today}&event_date=lte.${end}&select=*&order=event_date.asc,start_time.asc`)
  },
  async addCalendarEvent(phone, data) { return insert('calendar_events', { phone, ...data }) },
  async deleteCalendarEvent(id) { return remove('calendar_events', `id=eq.${id}`) },

  async getLendings(phone) { return query('lending', `?user_phone=eq.${phone}&select=*&order=created_at.desc`) },
  async addSplit(data){return rows('lending','POST','',data)},
  async addLending(data) { return insert('lending', data) },
  async updateLending(id, data) { return update('lending', `id=eq.${id}`, data) },
  async settleLending(id) { return update('lending', `id=eq.${id}`, { status: 'settled', settled_at: new Date().toISOString() }) },
  async deleteLending(id) { return remove('lending', `id=eq.${id}`) },

  async getMemories(phone, category) {
    const filter = category ? `&category=eq.${category}` : ''
    return query('viya_memory', `?${phoneFilter(phone)}${filter}&select=*&order=importance.desc,created_at.desc&limit=50`)
  },
  async addMemory(phone, content, type = 'fact', category = 'general', importance = 5) {
    return insert('viya_memory', { phone, content, memory_type: type, category, importance })
  },
}
