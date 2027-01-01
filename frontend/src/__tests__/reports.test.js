import {it,expect} from 'vitest'
import {reportIntent,periodReport} from '../lib/periods'
import {allocate,person} from '../lib/connections'
const api={home:async()=>({routine:{today:'2027-01-01'},daily_budget:1000,daily:[
 {date:'2027-01-01',type:'expense',paise:4235},
 {date:'2026-12-31',type:'expense',paise:1200},
 {date:'2027-01-02',type:'expense',paise:500000},
],goals:[{name:'Bike',target_amount:100,current_amount:10,deadline:'2027-01-04'}],
 reminders:[{enabled:true,title:'Review',freq:'weekly',weekday:'Saturday',time:'10:00'}]}),
 monthTransactions:async()=>[{amount:12,type:'expense',created_at:'2026-12-31T18:29:59'},{amount:999,type:'expense',created_at:'2026-12-31T18:30:00'}]}
it('distinguishes period questions from writes and planning',()=>{
 for(const [q,p] of [['tdy expense','Today'],['monthly','This month'],['weekly','This week'],['tmrw target','Tomorrow'],['inniku evlo selavu','Today'],['நேற்று செலவு','Yesterday']])expect(reportIntent(q)).toBe(p)
 for(const q of ['Spent 200 today','Set weekly reminder','My goals','Bike 6 months ₹60k','today food expense','last month vs this month'])expect(reportIntent(q)).toBeUndefined()
})
it('uses paise and correct IST boundaries',async()=>{
 const report=p=>periodReport(api,'test',p,'en')
 expect(await report('Today')).toContain('₹957.65')
 expect(await report('This week')).toContain('₹54.35')
 expect(await report('Last month')).toContain('₹12')
 expect(await report('Last month')).not.toContain('999')
 expect(await report('Last week')).toContain('No income')
 expect(await report('Tomorrow')).toContain('Bike · ₹30')
 expect(await report('Tomorrow')).toContain('10:00 Review')
})
it('allocates exact paise by weight',()=>{
 const members=[1,1,1].map((shares,key)=>({shares,key}))
 expect(Object.values(allocate('100',members))).toEqual([33.34,33.33,33.33])
 for(let n=1;n<500;n++){
   const parts=Object.values(allocate((n/100).toFixed(2),members))
   expect(parts.reduce((sum,x)=>sum+Math.round(x*100),0)).toBe(n)
   expect(Math.min(...parts)).toBeGreaterThanOrEqual(0)
 }
})
it('recognises legacy family invites and masks digits',()=>{
 const x=person({member_phone:'0000000152',owner_phone:'0000000153',connection_type:'friend',relation:'Parent'},'0000000152')
 expect(x.incoming&&x.family).toBe(true)
 expect(x.name).toBe('Family •0153')
})
