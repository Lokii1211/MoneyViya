import { Monitor, Moon, Sun, Palette } from 'lucide-react'
import { useApp } from '../lib/store'
import { tr } from '../lib/i18n'
import { accents, modes } from '../lib/presentation'

export default function Appearance({ compact = false }) {
  const { theme, accent, setTheme, setAccent } = useApp()
  const panel = <div className="look-panel">
    <div role="group" aria-label={tr('Appearance')} className="look-choices">
      {modes.map((mode, i) => {
        const Icon = [Sun, Moon, Monitor][i]
        return <button type="button" key={mode} onClick={() => setTheme(mode)} aria-pressed={theme === mode}>
          <Icon size={17} aria-hidden="true"/>{tr(['Light','Dark','Device'][i])}
        </button>
      })}
    </div>
    <div role="group" aria-label="Accent colour" className="look-choices">
      {accents.map(name => <button type="button" key={name} data-swatch={name}
        onClick={() => { setAccent(name); setTheme(name==='Frosted Aurora' ? 'light' : 'dark') }} aria-pressed={accent === name}>
        <i aria-hidden="true"/>{name}
      </button>)}
    </div>
  </div>
  return compact ? <details className="look-details">
    <summary><Palette size={18}/>{tr('Appearance')}<span>{accent}</span></summary>
    {panel}
  </details> : panel
}
