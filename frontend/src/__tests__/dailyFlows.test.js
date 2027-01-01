import {expect,it} from 'vitest'
import {splitGoals,combinedPlan} from '../lib/goalBasket'
import {dueOn,streakDays,validLog,logCoverage} from '../lib/checkin'
import {tr} from '../lib/i18n'
it('keeps the five year-end goals separate and never defaults the portfolio amount to the car',()=>{
  const d=splitGoals('Bro intha Year End kula New Car , New Land , New Home and Emeregcy Fund and Portfolio la 25L irukanum So Plan panu bro','2027-01-01')
  expect(d.items.map(r=>r.name)).toEqual(['Car','Land','Home','Emergency fund','Portfolio'])
  expect(d.deadline).toBe('2027-12-31')
  expect(d.amount).toBe(2500000)
  expect(d.items.every(r=>!r.target)).toBe(true)
  expect(combinedPlan(d.items,d.deadline,'2027-01-01')).toBeNull()
  expect(splitGoals('Car 5L and Home 50L plan').amount).toBeNull()
  expect(splitGoals('Bike 60k in 6 months')).toBeNull()
})
it('calculates remaining targets and the final partial month with paise precision',()=>{
  const items=[{name:'Trip',target:'3000',saved:'500.05'},{name:'Bike',target:'12000',saved:'500'}]
  expect(combinedPlan(items,'2027-12-31','2027-01-01')).toMatchObject({days:365,months:12,left:13999.95,monthly:1166.67,daily:38.36})
  expect(combinedPlan(items,'2027-01-31','2027-01-31')).toMatchObject({days:1,months:1,daily:13999.95})
  expect(combinedPlan(items,'2026-12-31','2027-01-01')).toBeNull()
})
it('handles month-end, leap years, weekdays, disabled and one-time reminders',()=>{
  const r={enabled:true,freq:'monthly',month_date:31}
  expect(dueOn(r,'2027-02-28')).toBe(true)
  expect(dueOn(r,'2028-02-28')).toBe(false)
  expect(dueOn(r,'2028-02-29')).toBe(true)
  expect(dueOn({...r,freq:'weekly',weekday:'Friday'},'2027-01-01')).toBe(true)
  expect(dueOn({...r,freq:'once',fire_date:'2027-01-02'},'2027-01-01')).toBe(false)
  expect(dueOn({...r,enabled:false},'2027-02-28')).toBe(false)
})
it('uses unique consecutive dates in IST without a sixty day cap',()=>{
  const today=new Date('2027-01-01T18:31:00Z')
  const days=Array.from({length:101},(_,i)=>({checked_date:new Date(Date.UTC(2027,0,2-i)).toISOString().slice(0,10)}))
  expect(streakDays([...days,days[0]],today)).toBe(101)
  expect(streakDays(days.slice(1),today)).toBe(100)
  expect(streakDays(days.slice(2),today)).toBe(0)
})
it('measures entries, never a medical score, and rejects invalid measurements',()=>{
  expect(logCoverage({})).toBe(0)
  expect(logCoverage({steps:500,mood:'low',water_glasses:1})).toBe(60)
  expect(validLog('steps',-1)).toBe(false)
  expect(validLog('sleep_hours',24.5)).toBe(false)
  expect(validLog('water_glasses',2.5)).toBe(false)
  expect(validLog('weight',60.2)).toBe(true)
})
it('localizes daily navigation and actions without changing internal keys',()=>{
  for(const lang of ['ta','hi','te','kn'])for(const text of ['Reminders','Wealth','Health','Plan a purchase','Budget','My goals','Add Habit','Profile','Home','Steps','Daily reminder','Ask Viya anything...']){
    expect(tr(text,lang)).not.toBe(text)
    expect(tr(text,'en')).toBe(text)
  }
})
import {nextReminder} from '../lib/checkin'
it('shows the actual next recurrence instead of tomorrow for every reminder',()=>{
  const now=new Date(2027,0,1,15)
  const r={enabled:true,time:'09:00:00',freq:'weekly',weekday:'Friday'}
  expect(nextReminder(r,now)).toEqual(new Date(2027,0,8,9))
  expect(nextReminder({...r,freq:'monthly',month_date:31},new Date(2027,0,31,10))).toEqual(new Date(2027,1,28,9))
  expect(nextReminder({...r,freq:'once',fire_date:'2027-01-01'},now)).toBeNull()
})
import {budgetUsage} from '../lib/checkin'
it('shows overspend even beyond a full bar and treats unset limits separately',()=>{
  expect(budgetUsage(42.35,0)).toMatchObject({pct:null,remaining:null,over:false})
  expect(budgetUsage(42.35,35)).toMatchObject({pct:121,remaining:-7.35,over:true,width:100})
  expect(budgetUsage(100.01,100).over).toBe(true)
  expect(logCoverage({water_glasses:1,mood:'neutral'})).toBe(20)
})
