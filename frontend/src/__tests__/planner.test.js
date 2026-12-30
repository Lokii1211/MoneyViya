import { it, expect } from 'vitest'
import { daysLeft, planDay } from '../lib/planner'
import { ledgerLabel, ledgerDate, ledgerMonth } from '../lib/account'

it('matches the public example and preserves fractional rupees', () => {
  expect(planDay('6000',1500,1000,10)).toEqual({daily:350,available:3500,shortfall:0})
  expect(planDay(1,0,0,3).daily).toBe(.33)
  expect(planDay(.3,.1,.2,7).available).toBe(0)
})
it('shows a shortfall without a negative allowance', () => {
  expect(planDay(300,350,20,2)).toEqual({daily:0,available:0,shortfall:70})
})
it('rejects missing numbers, negative bills and invalid periods', () => {
  for (const days of [0,1.5,367,Infinity]) expect(planDay(5,0,0,days)).toBeNull()
  for (const cash of ['',-1,NaN,'.',1.999]) expect(planDay(cash,0,0,1)).toBeNull()
  expect(planDay(2,-1,0,2)).toBeNull()
})
it('counts through midnight IST and handles leap years', () => {
  expect(daysLeft('2028-02-28T18:29:59Z')).toBe(2)
  expect(daysLeft('2028-02-28T18:30:00Z')).toBe(1)
  expect(daysLeft('2028-02-29T18:30:00Z')).toBe(31)
})
it('uses the same month and day for ledger labels and reports regardless of device time', () => {
  expect(ledgerDate(ledgerMonth(-1, '2026-12-31T18:30:00Z'))).toBe('2026-12-01')
  expect(ledgerLabel('2026-12-31T18:31:00')).toBe(ledgerLabel('2027-01-01T00:01:00+05:30'))
})
