import { describe, it, expect } from 'vitest'
import { effectiveMode, defaultPins, validPins, sectionFor } from '../lib/presentation'

describe('personal layout', () => {
  it('preserves overrides and follows device changes only in device mode', () => {
    expect(effectiveMode('light', true)).toBe('light')
    expect(effectiveMode('dark', false)).toBe('dark')
    expect(effectiveMode('device', true)).toBe('dark')
    expect(effectiveMode('device', false)).toBe('light')
    expect(effectiveMode(null, true)).toBe('light')
  })
  it('restores ordered shortcuts and discards malformed or obsolete lists', () => {
    const ids = [...defaultPins, 'renewals']
    expect(validPins(ids.slice(1), ids)).toEqual(ids.slice(1))
    for (const invalid of [null, [], ids, ['goals','goals','goals','goals'], ['x', ...ids.slice(1,4)]]) {
      expect(validPins(invalid, ids)).toEqual(defaultPins)
    }
  })
  it('distinguishes related screens from Home', () => {
    expect(sectionFor('/')).toBe('/')
    expect(sectionFor('/expenses?add=1')).toBe('/wealth')
    expect(sectionFor('/settings')).toBe('/profile')
    expect(sectionFor('/health')).toBe('/habits')
    expect(sectionFor('/chat')).toBeNull()
    expect(sectionFor('/search')).toBeNull()
  })
})
