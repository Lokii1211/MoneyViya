import { useLayoutEffect } from 'react'
import { useUserStore } from '../stores'
import { accents, effectiveMode } from './presentation'

export function AppProvider({ children }) {
  const theme = useUserStore(s => s.theme)
  const accent = useUserStore(s => s.accent)
  useLayoutEffect(() => {
    const root = document.documentElement
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      root.dataset.theme = effectiveMode(theme, media.matches)
      root.dataset.accent = accents.includes(accent) ? accent : accents[0]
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
