import { expect, it, vi, afterEach } from 'vitest'
import { cleanPhone, lastWeek, ledgerCSV, monthWindow, totals, validAmount } from '../lib/account'
import { api } from '../lib/supabase'
import { formatPhone } from '../lib/utils'

afterEach(() => vi.unstubAllGlobals())
it('preserves numbers starting with 91 and removes only an actual country code', () => {
  expect(cleanPhone('9112345678')).toBe('9112345678')
  expect(formatPhone('+91 91123 45678')).toBe('+91 91123 45678')
  expect(cleanPhone('0019112345678')).toBe('')
})
it('computes the correct Indian New Year boundary including leap years', () => {
  expect(monthWindow('2026-12-31T18:30:00Z')).toEqual(['2026-12-31T18:30:00.000Z','2027-01-31T18:30:00.000Z'])
  expect(monthWindow('2028-02-10T12:30:00Z')[1]).toBe('2028-02-29T18:30:00.000Z')
})
it('sums paise, excludes prior months and preserves a negative net', () => {
  const t = (amount, created_at, type='expense') => ({ amount, type, created_at })
  const time = '2026-12-31T18:30:00Z'
  expect(totals([t(500,'2026-12-31T18:29:00Z'), t('10.10', time), t(.20,time),t(1,time,'income')],time))
    .toEqual({income:1,expense:10.30,todaySpent:10.30,net:-9.30})
})
it('rejects negative, empty, non-finite and fractional paise values', () => {
  for (const v of [-1,0,NaN,'',Infinity,'12.345','1e3']) expect(validAmount(v)).toBe(false)
  expect(validAmount('11.05')).toBe(true)
})
it('exports only ledger fields and neutralises formula cells', () => {
  const csv = ledgerCSV([{created_at:'2026-12-31T18:31:00Z',type:'expense',amount:99,category:'Food',description:'=a,"b"',phone:'private'}])
  expect(csv).toContain('2027-01-01')
  expect(csv).toContain("'=a")
  expect(csv).not.toContain('private')
})
it('never retries a rejected password against a browser database', async () => {
  const fetch = vi.fn().mockResolvedValue({ok:false,status:401,json:async()=>({error:'Check details'})})
  vi.stubGlobal('fetch',fetch)
  expect(await api.login('9112345678','test-only')).toEqual({success:false,message:'Check details'})
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(fetch.mock.calls[0][0]).toBe('/api/auth')
})
it('loads every month page and fails visibly on a network error', async () => {
  vi.stubGlobal('localStorage',{getItem:()=> 'test-session'})
  const fetch = vi.fn().mockImplementationOnce(async()=>({ok:true,json:async()=>({ok:true,rows:Array(200).fill({})})}))
    .mockImplementationOnce(async()=>({ok:true,json:async()=>({ok:true,rows:[{}]})}))
    .mockRejectedValueOnce(new Error('offline'))
  vi.stubGlobal('fetch',fetch)
  expect(await api.monthTransactions('9112345678')).toHaveLength(201)
  expect(fetch.mock.calls[1][1].body).toContain('offset=200')
  await expect(api.monthTransactions('9112345678')).rejects.toThrow('offline')
})

it('summarises seven Indian dates across months, excluding older expenses and income', () => {
  const t = (created_at, amount=1, type='expense')=>({created_at, amount, type})
  const r = lastWeek([t('2026-12-25T18:29:59'),t('2026-12-25T18:30:00',2.15),
    t('2026-12-31T18:30:00',.25), t('2027-01-01T12:00:00',.1),
    t('2027-01-01T12:01:00',500,'income')],new Date('2027-01-01T12:30:00Z'))
  expect(r.active).toBe(2)
  expect(r.spent).toBe(2.50)
  expect(r.days[6].paise).toBe(35)
})
