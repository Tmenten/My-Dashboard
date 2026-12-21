import { locale, tr } from '../shared/i18n'
import { addDays, dayKey, fromKey } from '../shared/dates'

const format = options => {
  const formatter = new Intl.DateTimeFormat(locale(), options)
  return value => formatter.format(value)
}

export const time = format({ hour: '2-digit', minute: '2-digit' })
export const weekday = format({ weekday: 'long' })
export const shortWeekday = format({ weekday: 'short' })
export const dayAndMonth = format({ day: 'numeric', month: 'long' })
export const monthAndYear = format({ month: 'long', year: 'numeric' })
export const shortDate = format({ day: 'numeric', month: 'short' })
export const fullDate = format({ weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

export const capitalize = text => text.charAt(0).toUpperCase() + text.slice(1)

// "14:05" voor vandaag, "gisteren", en anders de datum.
export function when(ms, now) {
  if (!ms) return ''
  const key = dayKey(new Date(ms))
  const today = dayKey(now)
  if (key === today) return time(ms)
  if (key === addDays(today, -1)) return tr('gisteren')
  return shortDate(ms)
}

export function dayName(key, now) {
  const today = dayKey(now)
  if (key === today) return tr('Vandaag')
  if (key === addDays(today, 1)) return tr('Morgen')
  if (key === addDays(today, -1)) return tr('Gisteren')
  return capitalize(weekday(fromKey(key)))
}

// "vandaag", "morgen" of "do 24 dec", voor midden in een zin.
export function shortDay(key, now) {
  const today = dayKey(now)
  if (key === today) return tr('vandaag')
  if (key === addDays(today, 1)) return tr('morgen')
  if (key === addDays(today, -1)) return tr('gisteren')
  return `${shortWeekday(fromKey(key))} ${shortDate(fromKey(key))}`
}

export const count = (n, one, many) => `${n} ${tr(n === 1 ? one : many)}`

export const fullDay = key => capitalize(`${weekday(fromKey(key))} ${dayAndMonth(fromKey(key))}`)
