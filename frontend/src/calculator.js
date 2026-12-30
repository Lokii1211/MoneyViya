import { daysLeft, planDay } from './lib/planner'

const byId = id => document.getElementById(id)
const rupees = value => '₹' + value.toLocaleString('en-IN', {maximumFractionDigits: 2})
const fields = ['balance', 'bills', 'savings', 'days'].map(byId)
function update() {
  const [balance, bills, savings, days] = fields.map(field => field.value.trim())
  const result = planDay(balance, bills, savings, Number(days))
  byId('daily').textContent = result ? rupees(result.daily) : '—'
  byId('note').textContent = !result ? 'Enter non-negative amounts with up to two decimal places and 1 to 366 whole days.'
    : result.shortfall ? 'Your bills and savings exceed the balance by ' + rupees(result.shortfall) + '. Review your inputs.'
    : rupees(result.available) + ' to spend over ' + Number(days) + (Number(days) === 1 ? ' day.' : ' days.')
}
fields.forEach(field => field.addEventListener('input', update))
byId('month').onclick = () => { byId('days').value = daysLeft(); update() }
byId('clear').onclick = () => { fields.slice(0,3).forEach(f=>{ f.value = '0' }); update(); fields[0].select() }
byId('copy').onclick = async () => {
  const url = 'https://heyviya.vercel.app/daily-budget-calculator.html?utm_source=share'
  try { await navigator.clipboard.writeText(url); byId('copy').textContent = 'Link copied without amounts' }
  catch { byId('copy').textContent = url }
}
update()
