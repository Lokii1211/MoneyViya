import { Capacitor } from '@capacitor/core'

export const native = Capacitor.isNativePlatform()
export const android = Capacitor.getPlatform() === 'android'
export function endpoint(path, bundled = native) {
  if (!/^\/api\/[a-z0-9/-]+(?:\?[^#]*)?$/i.test(path) || path.includes('..')) throw new Error('Invalid API route')
  return bundled ? 'https://heyviya.vercel.app' + path : path
}
export function viyaFetch(path, options) {
  return fetch(endpoint(path), { ...options, redirect: 'error' })
}
