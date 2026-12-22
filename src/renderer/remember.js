// Onthoudt de laatste antwoorden op dit toestel. Zo staat er meteen iets op het scherm, en zie je
// zonder verbinding wat je het laatst zag. E-mail wordt hier nooit bewaard.
// Een antwoord geldt enkel voor de versie die het bewaarde: na een update kan de vorm anders zijn.
import { dayKey } from '../shared/dates'

const PREFIX = 'laatst:'
const KEEP = ['settings', 'agenda', 'tasks', 'news', 'weather', 'focus', 'study']
const MAX_AGE = 14 * 24 * 60 * 60 * 1000

const keyOf = (name, input) => {
  const { force, ...rest } = input && typeof input === 'object' ? input : {}
  return `${PREFIX}${name}:${JSON.stringify(rest)}`
}
const keys = () => Object.keys(localStorage).filter(key => key.startsWith(PREFIX))
const read = key => {
  try {
    const kept = JSON.parse(localStorage.getItem(key))
    return kept?.version === APP_VERSION ? kept : null
  } catch {
    return null
  }
}

export function remember(name, input, data) {
  if (!KEEP.includes(name) || input?.once) return
  if (name === 'agenda') {
    // Alleen de weken rond vandaag; andere maanden zijn maar even in beeld.
    const today = dayKey(new Date())
    if (input.fromDay > today || input.toDay < today) return
  }
  const key = keyOf(name, input)
  try {
    for (const other of keys()) {
      const same = other.startsWith(`${PREFIX}${name}:`) && other !== key
      if (same && (name === 'agenda' || !(Date.now() - read(other)?.at < MAX_AGE))) localStorage.removeItem(other)
    }
    localStorage.setItem(key, JSON.stringify({ at: Date.now(), version: APP_VERSION, data }))
  } catch {
    // Vol of geblokkeerd: dan gewoon zonder.
  }
}

export const recall = (name, input) => read(keyOf(name, input))?.data

// Wanneer dit toestel het laatst iets van het dashboard kreeg.
export const lastSeen = () => read(keyOf('tasks'))?.at

export function forget() {
  for (const key of keys()) localStorage.removeItem(key)
}
