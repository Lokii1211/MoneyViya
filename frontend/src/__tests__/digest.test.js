import {it,expect,vi} from 'vitest'
import {categoryIntent,periodReport} from '../lib/periods'
import {dayPlan,weekComparison,ledgerSlice,habitDays,billWindow,dateRange} from '../lib/digest'
import {reminderCalendar} from '../lib/checkin'

const today='2027-01-01'
const snapshot={routine:{today},daily:[{date:today,type:'expense',paise:4299}],daily_budget:500,
  goals:[{target_amount:100,current_amount:0,deadline:'2027-01-04'},{target_amount:150,current_amount:50,deadline:'2027-01-06'}],
  habits:[{done:true},{done:false}],reminders:[{enabled:true,time:'18:30',freq:'weekly',weekday:'Saturday',title:'Walk'}],
  bills:[{due_date:today,name:'Today'},{due_date:'2026-12-31',name:'Before'},{due_date:'2027-01-02',name:'Tomorrow',amount:100},{due_date:today,status:'paid'}]}
it('uses the spending cap once and keeps bills and savings separate',()=>{
  expect(dayPlan(snapshot)).toMatchObject({left:457.01,spent:42.99,target:41.67,done:1,total:2})
  expect(dayPlan(snapshot,1)).toMatchObject({target:53.34,spent:0,left:500,reminders:[{title:'Walk'}],bills:[{name:'Tomorrow'}]})
  expect(dayPlan({...snapshot,daily_budget:30})).toMatchObject({left:-12.99})
  expect(dayPlan({...snapshot,daily_budget:null}).left).toBeNull()
})
it('does not mark bills overdue before the calendar day has ended',()=>{
  expect(billWindow(snapshot.bills,today).late.map(b=>b.name)).toEqual(['Before'])
})
const txn=(amount,created_at,category='🍔 Food',type='expense')=>({amount,created_at,category,type})
const rows=[txn(5,'2026-12-20T18:30:00'),txn(77,'2026-12-26T05:00:00'),txn(24,'2026-12-27T18:29:59'),txn(1,'2026-12-27T18:30:00'),txn(2.22,'2026-12-31T18:30:00','food'),txn(12,'2027-01-01T18:29:59','Salary','income'),txn(91,'2027-01-01T18:30:00')]
it('compares Monday to Friday against the prior Monday to Friday across New Year',()=>{
  const result=weekComparison(rows,today)
  expect(result.current).toMatchObject({spent:3.22,income:12,net:8.78,start:'2026-12-28',categories:[{name:'Food',amount:3.22}]})
  expect(result.previous.spent).toBe(5)
  expect(result.bars.map(b=>b.amount)).toEqual([1,0,0,0,2.22,null,null])
  expect(weekComparison([],today).change).toBeNull()
})
it('includes over 100 transactions without floating point drift',()=>{
  expect(ledgerSlice(Array(314).fill(rows[4]),today,today).spent).toBe(697.08)
})
it('uses UTC endpoints for inclusive ledger date boundaries',async()=>{
  const read=vi.fn()
  await dateRange({transactionRange:read},'qa',today,today)
  expect(read).toHaveBeenCalledWith('qa','2026-12-31T18:30:00.000Z','2027-01-01T18:30:00.000Z')
})
it('retrieves exact named expenses and breakdowns, leaving writes to confirmation',async()=>{
  const api={home:async()=>snapshot,transactionRange:async()=>[...rows,txn(7,'2027-01-01T10:00:00','Bills')]}
  const filter=categoryIntent('today food expense')
  expect(filter).toEqual({period:'Today',category:'food'})
  const text=await periodReport(api,'qa','Today','en',filter)
  expect(text).toContain('Food · ₹2.22')
  expect(text).not.toContain('Bills')
  expect(await periodReport(api,'qa','Today','en',categoryIntent('tdy category breakdown'))).toContain('₹9.22')
  expect(categoryIntent('this month category breakdown').period).toBe('This month')
  for(const q of ['Log 120 food today','Add a food budget','tmrw food expense','buy food today','this month food vs shopping'])expect(categoryIntent(q)).toBeUndefined()
})
it('shows distinct completed habits per IST day, ignoring stale IDs',()=>{
  const days=habitDays([1,1,2,3].map(habit_id=>({habit_id,checked_date:today})),[{id:1},{id:2}],today)
  expect(days.map(d=>d.ids.length)).toEqual([0,0,0,0,0,0,2])
})
it('exports the next private calendar event with correct month end rules',()=>{
  const r={id:'12-abc',enabled:true,freq:'monthly',month_date:31,time:'07:30',title:'My secret title'}
  const now=new Date(2027,0,31,8)
  const text=reminderCalendar(r,now)
  expect(text).toContain('DTSTART:20270228T073000')
  expect(text).toContain('BYMONTHDAY=28,29,30,31;BYSETPOS=-1')
  expect(text).not.toContain('secret')
  expect(reminderCalendar({...r,freq:'weekly',weekday:'Sunday'},now)).toContain('BYDAY=SU')
  expect(reminderCalendar({...r,freq:'once',fire_date:'2027-02-07'},now)).not.toContain('RRULE')
  expect(()=>reminderCalendar({...r,enabled:false},now)).toThrow()
})
