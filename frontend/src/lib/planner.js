import { ledgerDate } from './account'

export function daysLeft(now = new Date()) {
  const [y, m, d] = ledgerDate(now).split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).getUTCDate() - d + 1
}

export function planDay(balance, bills, savings, days) {
  const inputs = [balance, bills, savings]
  if (!inputs.every(v => /^\d{1,10}(\.\d{1,2})?$/.test(String(v))) ||
      !Number.isInteger(days) || days < 1 || days > 366) return null
  const [cash, due, saved] = inputs.map(v => Math.round(Number(v) * 100))
  const net = cash - due - saved
  const daily = Math.floor(Math.max(0, net) / days)
  return { daily: daily / 100, shortfall: Math.max(0, -net) / 100, available: Math.max(0, net) / 100 }
}
