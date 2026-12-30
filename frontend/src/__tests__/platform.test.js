import { expect, it } from 'vitest'
import { endpoint } from '../lib/platform'

it('routes bundled API calls to Viya without changing web previews', () => {
  expect(endpoint('/api/auth', true)).toBe('https://heyviya.vercel.app/api/auth')
  expect(endpoint('/api/chat?action=ocr_bill', true)).toBe('https://heyviya.vercel.app/api/chat?action=ocr_bill')
  expect(endpoint('/api/auth', false)).toBe('/api/auth')
  for (const path of ['//evil.invalid', '/api/../auth','https://example.org/api/chat']) expect(()=>endpoint(path,true)).toThrow()
})
