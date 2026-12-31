import { expect,it,vi } from 'vitest'
import { homeSummary,goalPlan,challenges,challengeInvite } from '../lib/rhythm'
import { api } from '../lib/supabase'

const snapshot={routine:{today:'2027-01-02'},daily:[
  {date:'2026-12-27',type:'expense',paise:1234},{date:'2026-12-26',type:'expense',paise:9000},
  {date:'2027-01-01',type:'income',paise:40000},{date:'2027-01-01',type:'expense',paise:2590},
  {date:'2027-01-02',type:'expense',paise:10},{date:'2027-01-03',type:'expense',paise:11},
]}
it('preserves India day and month boundaries when the home response spans two years',()=>{
  const {week,...month}=homeSummary(snapshot)
  expect(month).toEqual({income:400,expense:26,todaySpent:.1,savings:374,hasPurchases:true})
  expect(week.spent).toBe(38.34)
})
it('counts tracked days once, excludes blank days and respects the exact budget',()=>{
  const {week}=homeSummary(snapshot)
  const results=challenges(week,['2027-01-02','2026-12-31','2026-12-31'],12.34)
  expect(results.map(c=>c.count)).toEqual([4,3,3])
  expect(challenges(homeSummary(null).week,[],100).every(c=>!c.count)).toBe(true)
})
it('plans to the next paise, including the due date and excluding past dates',()=>{
  const g={current_amount:0,target_amount:100,deadline:'2027-01-03'}
  expect(goalPlan(g,'2027-01-01').perDay).toBe(33.34)
  expect(goalPlan(g,'2027-01-03').perDay).toBe(100)
  expect(goalPlan(g,'2027-01-04').perDay).toBeNull()
  expect(goalPlan({...g,current_amount:99.99})).toMatchObject({percent:99,remaining:.01})
})
it('shares the public invitation without profile data',()=>{
  expect(JSON.stringify(challengeInvite())).not.toMatch(/₹|[0-9]{4}|phone|ref=|balance/)
  expect(challengeInvite().url).toContain('/seven-day-challenge.html')
})
it('updates only the displayed active goal and rejects overpayment and concurrent changes',async()=>{
  const goal={status:'active',current_amount:9.9,target_amount:10}
  const request=vi.fn().mockResolvedValue({ok:true,status:200,json:async()=>({ok:true,rows:[]})})
  vi.stubGlobal('fetch',request)
  vi.stubGlobal('localStorage',{getItem:()=>''})
  try{
    expect(await api.addToGoal(1,.11,goal)).toBeNull()
    expect(request).not.toHaveBeenCalled()
    expect(await api.addToGoal(1,.10,goal)).toBeNull()
    expect(JSON.parse(request.mock.calls[0][1].body)).toMatchObject({
      params:'id=eq.1&status=eq.active&current_amount=eq.9.9',data:{current_amount:10,status:'achieved'}})
  }finally{vi.unstubAllGlobals()}
})
