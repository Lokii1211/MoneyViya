export const accents = ['Obsidian Amber', 'Cyber Mint AI', 'Frosted Aurora']
export const modes = ['light', 'dark', 'device']

export function effectiveMode(mode, darkDevice) {
  return mode === 'dark' || (mode === 'device' && darkDevice) ? 'dark' : 'light'
}

export function sectionFor(path) {
  const slug = path.split(/[?#]/)[0].split('/')[1]
  if (!slug) return '/'
  const sections = {
    reminders: ['reminders','calendar','medicine','notifications','notification-settings'],
    habits: ['habits','health','journal','meals','sleep','challenges'],
    wealth: ['wealth','expenses','budget','bills','report','goals','splits','lending','bank-connect',
      'portfolio','subscriptions','insights','predictions','weekly-report','review'],
    profile: ['profile','settings','delete-account','family','friends','referral','rewards','premium','community','leaderboard']
  }
  const match = Object.keys(sections).find(key => sections[key].includes(slug))
  return match ? '/' + match : null
}

export const defaultPins = ['expense','brief','goals','insights']
export function validPins(pins, available) {
  return Array.isArray(pins) && pins.length === 4 && new Set(pins).size === 4 &&
    pins.every(id => available.includes(id)) ? pins : defaultPins
}
