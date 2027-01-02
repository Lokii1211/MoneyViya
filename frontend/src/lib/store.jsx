import { useLayoutEffect } from 'react'
import { useUserStore } from '../stores'
import { StatusBar, Style } from '@capacitor/status-bar'
import { native } from './platform'
import { effectiveMode } from './presentation'

export function AppProvider({ children }) {
  const theme = useUserStore(s => s.theme)
  const accent = useUserStore(s => s.accent)
  useLayoutEffect(() => {
    const root = document.documentElement
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      root.dataset.theme = effectiveMode(theme, media.matches)
      root.dataset.accent = accent
      const color = getComputedStyle(root).getPropertyValue('--paper').trim()
      const meta = document.querySelector('meta[name="theme-color"]')
      if (meta && color) meta.content = color
      if (native) {
        const style = root.dataset.theme === 'light' ? Style.Light : Style.Dark
        StatusBar.setStyle({ style }).catch(() => {})
        if (color) StatusBar.setBackgroundColor({ color }).catch(() => {})
      }
    }
    apply()
    if (theme === 'device') {
      media.addEventListener('change', apply)
      return () => media.removeEventListener('change', apply)
    }
  }, [theme, accent])
  return children
}

export function useApp() {
  return useUserStore()
}
