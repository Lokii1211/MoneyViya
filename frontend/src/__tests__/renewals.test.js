import {describe,it,expect} from 'vitest'
import {nextDue,daysUntil,renewalSummary,suggestions,possibleDuplicate,renewalQuestion} from '../lib/renewals'
import {challenges} from '../lib/rhythm'
import {lastWeek} from '../lib/account'
const today='2027-01-01'
const plan={name:'Stream One',bill_type:'subscription',status:'pending',frequency:'weekly',amount:'100.00',due_date:today}
const expense=(created_at,description='Stream One',amount=100)=>({created_at,amount,description,type:'expense',category:'Entertainment'})
const recent=['2026-12-14','2026-12-21','2026-12-28'].map(d=>expense(d))
describe('Renewal review',()=>{
  it('handles today, past dates, invalid dates and absence',()=>{
    expect([today,'2026-12-31','2027-02-29',null].map(d=>daysUntil(d,today))).toEqual([0,-1,null,null])
  })
  it('restores month ends and leap days',()=>{
    const p={...plan,frequency:'monthly',due_date:'2027-01-31',notes:'viya-day:31'}
    expect(nextDue(p)).toBe('2027-02-28')
    expect(nextDue({...p,due_date:nextDue(p)})).toBe('2027-03-31')
    expect(nextDue({...p,due_date:'2027-02-28',notes:'viya-day:29',frequency:'yearly'})).toBe('2028-02-29')
    expect(nextDue({...plan,due_date:'2026-12-29'})).toBe('2027-01-05')
  })
  it('counts only open explicit plans and uses 52 weeks',()=>{
    expect(renewalSummary([plan,{...plan,status:'paid'},{...plan,bill_type:'rent',frequency:'monthly'}],today))
      .toMatchObject({month:433.33,year:5200,soon:100,active:[plan]})
  })
  it('separates past due, upcoming and undated charges without rounding each plan',()=>{
    const bills=['2026-12-31','2027-01-07','2027-01-08',null].map(due_date=>({...plan,amount:10.01,frequency:'yearly',due_date}))
    expect(renewalSummary(bills,today)).toMatchObject({month:3.34,year:40.04,soon:10.01,late:10.01})
  })
  it('grouping is stable for reverse order, different case and same day copies',()=>{
    expect(suggestions([...recent,expense('2026-12-21','STREAM ONE')].reverse(),[],today)[0])
      .toMatchObject({frequency:'weekly',due_date:'2027-01-04',amount:100})
    expect(suggestions(recent,[plan],today)).toEqual([])
  })
  it('declines incomplete, ambiguous or stale evidence',()=>{
    for(const x of [recent.slice(1),recent.map(r=>({...r,type:'income'})),recent.map(r=>({...r,description:'Food'})),
      [...recent.slice(0,2),recent[1]],[...recent.slice(0,2),expense('2026-12-28','Stream One',101)]])
      expect(suggestions(x,[],today)).toEqual([])
    expect(suggestions(recent,[],'2027-04-01')).toEqual([])
  })
  it('uses calendar dates for monthly suggestions',()=>{
    const found=suggestions(['2026-11-30','2026-12-31','2027-01-31'].map(d=>expense(d)),[],'2027-02-03')
    expect(found[0]).toMatchObject({due_date:'2027-02-28',notes:'viya-day:31',frequency:'monthly'})
  })
  it('warns for likely duplicates within India day only',()=>{
    const r=expense('2026-12-31T18:30:00','Stream One',42.35)
    const check=(memo,kind='expense')=>possibleDuplicate([r],kind,'42.35','🎬 Entertainment',memo,today)
    expect(check('STREAM ONE')).toBe(r)
    expect(check('')).toBe(r)
    expect(check('A different shop')).toBeUndefined()
    expect(check('','income')).toBeUndefined()
    expect(possibleDuplicate([r],'expense',42.35,'Entertainment','','2026-12-31')).toBeUndefined()
  })
  it('keeps read queries separate from actions',()=>{
    for(const q of ['my subscriptions','என் சந்தாக்கள்','renewals','en subscription evlo?'])expect(renewalQuestion(q)).toBe(true)
    for(const q of ['cancel subscription','paid ₹100 subscription','add renewal'])expect(renewalQuestion(q)).toBe(false)
  })
  it('does not give budget progress before a limit is set',()=>{
    expect(challenges(lastWeek([],new Date(today)),[today],null)[1].count).toBe(0)
  })
})
