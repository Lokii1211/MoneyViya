import { android } from './platform'

export const reminderId = 525301
export function reminderSpec(time) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error('Choose a valid time.')
  const [hour, minute] = time.split(':').map(Number)
  return {id:reminderId,title:'Viya · Daily check-in',body:'Check your goals and habits. Log spending or a no-spend day.',
    schedule:{on:{hour,minute},repeats:true},extra:{route:'daily-check'}}
}

async function notifications() {
  if (!android) throw new Error('Available in the Android app.')
  return (await import('@capacitor/local-notifications')).LocalNotifications
}

export async function dailyTime() {
  const plugin = await notifications()
  const pending = (await plugin.getPending()).notifications.find(n=>n.id===reminderId)
  if (!pending || (await plugin.checkPermissions()).display!=='granted') return ''
  const at = pending.schedule?.on
  return at ? [at.hour,at.minute].map(v=>String(v).padStart(2,'0')).join(':') : localStorage.getItem('mv_daily_time') || ''
}

export async function cancelDaily() {
  if (!android) return
  const plugin = await notifications()
  await plugin.cancel({notifications:[{id:reminderId}]})
  localStorage.removeItem('mv_daily_time')
}

export async function setDaily(time) {
  const spec = reminderSpec(time)
  const plugin = await notifications()
  if ((await plugin.requestPermissions()).display!=='granted') throw new Error('Enable notifications for Viya in Android settings.')
  await cancelDaily()
  await plugin.schedule({notifications:[spec]})
  localStorage.setItem('mv_daily_time',time)
  if (!(await dailyTime())) throw new Error('Android could not confirm the reminder.')
}
