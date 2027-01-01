import {expect, it} from 'vitest'
import {actionFor,parseCoach,forecast,rupees,refinePlan,remindTime,calendarInvite,monthlyRoom,encouragement,deadlineFor} from '../lib/coach'

it('builds a plan from Tanglish without inventing income or spending',()=>{
  const draft=parseCoach('Bike ₹60,000 vaanganum in 6 months, salary 30k, expenses ₹22,000')
  expect(draft).toMatchObject({kind:'plan',name:'Bike',target:60000,income:30000,cost:22000,count:6,period:'months'})
  expect(forecast(draft,'2027-01-01')).toMatchObject({days:181,deadline:'2027-06-30',monthly:10000,perDay:331.5,need:32000,gap:2000,alternative:8})
  expect(forecast({...draft,count:8},'2027-01-01')).toMatchObject({monthly:7500,gap:-500,need:29500})
})
it('keeps starting savings separate from income and the amount left',()=>{
  const draft=parseCoach('I want to buy a laptop for ₹1 lakh in 10 months, already saved ₹25k')
  expect(draft).toMatchObject({name:'Laptop',target:100000,saved:25000,count:10})
  expect(forecast(draft)).toMatchObject({remaining:75000,monthly:7500,need:null,gap:null})
  expect(forecast({...draft,saved:100001})).toBeNull()
  expect(forecast({...draft,count:0})).toBeNull()
})
it('understands amounts without treating dates and time as prices',()=>{
  expect(rupees('1,23,000.99')).toBe(123000.99)
  expect(rupees('1.2 lakhs')).toBe(120000)
  for(const n of ['0','1,00','-500','4.003','1e5','NaN'])expect(rupees(n)).toBeNull()
  expect(parseCoach('Bike vaanganum 3 months')).toMatchObject({kind:'plan',count:3,target:''})
  expect(parseCoach('Save for bike 5000 in 10 days remind me daily at 7:05 pm')).toMatchObject({target:5000,count:10,period:'days',time:'19:05'})
  expect(parseCoach('Goal by 2027-02-14').target).toBe('')
})
it('never books future plans, negatives or questions',()=>{
  for(const text of ['Did I spend 500?', 'I want to buy a bike for 50k', 'Will I earn 10k?','Spent -₹500','I earn 80k monthly','I already paid ₹50','I did not pay ₹500','What if I spent 500?','naan evlo earn pannanum and evlo save pannanum'])expect(parseCoach(text)?.kind).not.toBe('entry')
  expect(parseCoach('Spent ₹120.25 on lunch')).toMatchObject({kind:'entry',income:false,amount:120.25,category:'Food'})
  expect(parseCoach('Received 30k salary')).toMatchObject({kind:'entry',income:true,amount:30000})
  expect(parseCoach('How much did I earn this month?').kind).toBe('summary')
  expect(parseCoach('Saved 250 for bike')).toMatchObject({kind:'progress',amount:250})
})
it('accepts only grounded AI suggestions and no model actions',()=>{
  const draft=parseCoach('Want a guitar 3 months')
  expect(refinePlan(draft,'Want a guitar 3 months',{name:'guitar',income:3,target:999999,kind:'entry'})).toMatchObject({kind:'plan',name:'guitar',income:'',target:''})
})
it('rounds up in paise and handles deadlines across India calendar boundaries',()=>{
  expect(forecast({target:'100',period:'days',count:3},'2028-02-28')).toMatchObject({deadline:'2028-03-01',perDay:33.34,monthly:null})
  expect(deadlineFor('2027-01-01',1,'days')).toBe('2027-01-01')
  expect(monthlyRoom('500.10','500.11')).toBe(-0.01)
  expect(monthlyRoom('1k','')).toBeNull()
  expect(encouragement({current_amount:500,target_amount:1000})).toContain('₹250 to reach 75%')
})
it('keeps private details out of daily reminders and handles midnight',()=>{
  expect(remindTime('at 12 am')).toBe('00:00')
  expect(remindTime('at 12:03pm')).toBe('12:03')
  expect(remindTime('at 25:03')).toBe('')
  expect(actionFor('Daily read 20 minutes at 7pm')).toMatchObject({kind:'habit',name:'read 20 minutes',time:'19:00'})
  expect(parseCoach('Remind me daily at 9pm')).toMatchObject({kind:'reminder',time:'21:00'})
  const ics=calendarInvite('06:00',new Date(2026,11,31,20))
  expect(ics).toContain('DTSTART:20270101T060000')
  expect(ics).toContain('RRULE:FREQ=DAILY')
  expect(ics).not.toMatch(/₹|salary|balance/i)
  expect(()=>calendarInvite('27:01')).toThrow()
})
