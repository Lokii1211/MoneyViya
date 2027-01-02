import { describe, it, expect } from 'vitest'
import { appearance, effectiveMode, defaultPins, validPins, sectionFor } from '../lib/presentation'

describe('personal layout', () => {
  it('starts in Frosted Aurora light for new and incomplete profiles', () => {
    for (const saved of [undefined, null, {}, {theme:'unknown', accent:'retired'}]) {
      expect(appearance(saved)).toEqual({accent:'Frosted Aurora',theme:'light'})
    }
    expect(appearance({theme:'dark'})).toEqual({theme:'dark',accent:'Frosted Aurora'})
  })
  it('keeps saved modes independent of accents and uses preset defaults when switching', () => {
    for (const accent of ['Cyber Mint AI','Obsidian Amber','Frosted Aurora']) {
      for (const theme of ['light','dark','device']) expect(appearance({theme,accent})).toEqual({theme,accent})
      expect(appearance({accent}).theme).toBe(accent === 'Frosted Aurora' ? 'light' : 'dark')
    }
  })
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
