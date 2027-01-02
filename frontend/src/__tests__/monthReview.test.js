import { it, expect, vi } from 'vitest'
import { monthReview, monthBounds, loadMonths } from '../lib/monthReview'

const expense = (created_at,amount=10) => ({created_at,amount,type:'expense',category:'Coffee'})
const now = new Date('2027-01-03T13:00Z')

it('counts Indian midnight, including timezone-free UTC records', () => {
  const d = monthReview([expense('2026-12-31T18:29:59'),expense('2026-12-31T18:30:00'),expense('2027-01-04')],now)
  expect(d.spent).toBe(10)
  expect(d.prior).toBe(0)
  expect(d.previous).toBe('2026-12')
  expect(d.change).toBeNull()
  expect(d.projected).toBeNull()
})
it('compares only matching calendar days without truncating actual spend', () => {
  expect(monthBounds('2024-02-14').days).toBe(29)
  const d = monthReview([expense('2024-02-29'),expense('2024-03-29',8),expense('2024-03-30',12)],'2024-03-31')
  expect([d.paired,d.spent,d.pairedSpend,d.prior,d.change]).toEqual([29,20,8,10,-2])
  expect(d.categories[0].compared).toBe(8)
})
it('uses paise across more than 300 rows and requires three separate expense days',async () => {
  const many = Array.from({length:350},()=>expense('2027-01-01','0.10'))
  expect(monthReview(many,now).projected).toBeNull()
  const api = {
    transactionRange:vi.fn().mockResolvedValue([...many,expense('2027-01-02',20),expense('2027-01-03',5)]),
    billLedger:vi.fn().mockResolvedValue([{due_date:'2027-01-03',amount:3},{due_date:'2027-01-03',amount:7,status:'paid'},{due_date:'2027-02-01',amount:7}])
  }
  const d = await loadMonths(api,'fixture',now,true)
  expect(api.transactionRange).toHaveBeenCalledWith('fixture','2026-11-30T18:30:00.000Z','2027-01-31T18:30:00.000Z')
  expect([d.spent,d.income,d.projected,d.dueTotal]).toEqual([60,0,620,3])
})
it('separates failed fetches from empty periods',async () => {
  expect(monthReview([],now).projected).toBeNull()
  await expect(loadMonths({transactionRange:vi.fn().mockRejectedValue(Error('offline'))},'fixture',now,false)).rejects.toThrow('offline')
})
