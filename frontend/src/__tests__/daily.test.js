import { expect, it } from 'vitest'
import { checkinWeek, lastWeek } from '../lib/account'
import { reviewWeeks } from '../lib/insights'
import { reminderSpec, reminderId } from '../lib/dailyReminder'

const now = new Date('2027-01-01T00:00:00+05:30')
const expense = (created_at,amount='10.10',category='Tea') => ({type:'expense',amount,category,created_at})
it('separates an untracked day from an explicit ₹0 check-in',()=>{
  const week=lastWeek([],now)
  expect(checkinWeek(week,[]).today).toBe('open')
  expect(checkinWeek(week,['2027-01-01','2027-01-01','2026-12-25'])).toMatchObject({today:'no spend',completed:1})
})
it('uses the actual expense even when the check-in list is stale',()=>{
  const week=lastWeek([expense('2026-12-31T18:30:00')],now)
  expect(checkinWeek(week,['2027-01-01'])).toMatchObject({today:'logged',completed:1})
})
it('compares adjacent seven day windows around midnight IST and ignores income',()=>{
  const rows=[expense('2026-12-18T18:29:59'),expense('2026-12-18T18:30:00','0.10'),
    expense('2026-12-25T18:29:59','0.20'),expense('2026-12-25T18:30:00','0.29'),
    {...expense(now.toISOString()),type:'income'},expense('2027-01-02T02:00:00Z'),expense('bad')]
  expect(reviewWeeks(rows,now)).toMatchObject({current:{spent:0.29},prior:{spent:0.30},difference:-0.01})
  expect(reviewWeeks([],now).difference).toBeNull()
})
it('needs three separate India dates with matching amount and category to show a possible repeat',()=>{
  const rows=[expense('2026-12-25T19:30:00Z'),expense('2026-12-26T04:00:00Z'),expense('2026-12-31T14:30:00Z'),
    expense('2026-12-28T14:30:00Z','10.11'),expense('2026-12-29T14:30:00Z','10.10','Food')]
  expect(reviewWeeks(rows,now).repeats).toEqual([])
  expect(reviewWeeks([...rows,expense(now.toISOString(),10.1,' ☕️ TEA ')],now).repeats).toEqual([{category:'tea',amount:10.1,days:3}])
})
it('uses one device reminder with valid wall time and no amounts',()=>{
  for(const time of ['24:00','12:60','-1:00','5:00',''])expect(()=>reminderSpec(time)).toThrow()
  const spec=reminderSpec('00:05')
  expect(spec).toMatchObject({id:reminderId,schedule:{on:{hour:0,minute:5},repeats:true}})
  expect(spec.title+spec.body).not.toMatch(/[₹0-9]/)
  expect(reminderSpec('22:00').id).toBe(spec.id)
})

it('sorts category changes in paise and merges manual and chat categories',()=>{
  const report=reviewWeeks([expense('2026-12-23T08:30:00Z','10.10','Food'),
    expense('2026-12-30T08:30:00Z','12.40','🍔 Food'),
    expense('2026-12-29T08:30:00Z','20','Transport')],now)
  expect(report.changes).toEqual([
    {category:'transport',previous:0,latest:20,change:20},
    {category:'food',previous:10.1,latest:12.4,change:2.3}])
  expect(report.difference).toBe(22.3)
})
