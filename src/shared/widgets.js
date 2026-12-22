// De widgets op Home. Telefoon en groot scherm hebben elk hun eigen indeling.
// Formaten: s is klein, m is breed, l is breed en hoog.
const TYPES = {
  agenda: ['m', 's', 'l'],
  tasks: ['s', 'm', 'l'],
  study: ['m', 's', 'l'],
  mail: ['s', 'm', 'l'],
  news: ['m', 's', 'l'],
  weather: ['s', 'm', 'l'],
  smc: ['m', 's', 'l'],
  link: ['s', 'm'],
  plan: ['m'],
  month: ['l'],
  note: ['s', 'm', 'l']
}
const START = {
  phone: [['agenda', 'm'], ['tasks', 'm'], ['study', 'm'], ['weather', 's'], ['mail', 's'], ['news', 'm']],
  desk: [['tasks', 'l'], ['agenda', 'l'], ['study', 'm'], ['mail', 'm'], ['news', 'm'], ['weather', 'm'], ['plan', 'm']]
}
const MAX = 40
const PART = { study: 'focus' } // het onderdeel waar een widget bij hoort, als dat anders heet
const text = (value, max) => (typeof value === 'string' ? value : '').slice(0, max)

// Vult https:// aan en geeft null als het geen gewoon webadres is.
function webAddress(input) {
  const value = String(input || '').trim()
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`)
    return ['http:', 'https:'].includes(url.protocol) && url.hostname ? url.href.slice(0, 2000) : null
  } catch {
    return null
  }
}

const EXTRA = {
  weather: w => {
    const known = Number.isFinite(w.lat) && Math.abs(w.lat) <= 90 && Number.isFinite(w.lon) && Math.abs(w.lon) <= 180
    return known ? { place: text(w.place, 80), lat: w.lat, lon: w.lon } : {}
  },
  link: w => {
    const url = webAddress(w.url)
    return url && { name: text(w.name, 60).trim() || new URL(url).hostname, url }
  },
  smc: w => {
    const url = webAddress(w.url)
    return url && { url }
  },
  note: w => ({ text: text(w.text, 2000) })
}

function cleanList(list) {
  const seen = new Set()
  return list.slice(0, MAX).flatMap(w => {
    const id = text(w?.id, 40)
    if (!id || seen.has(id) || !Object.hasOwn(TYPES, w.type)) return []
    const extra = EXTRA[w.type] ? EXTRA[w.type](w) : {}
    if (!extra) return []
    seen.add(id)
    return [{ id, type: w.type, size: TYPES[w.type].includes(w.size) ? w.size : TYPES[w.type][0], ...extra }]
  })
}

// `hidden`: onderdelen die uitstaan, horen niet in de beginindeling.
function cleanHomes(input, hidden = []) {
  const list = key =>
    Array.isArray(input?.[key])
      ? cleanList(input[key])
      : START[key].filter(([type]) => !hidden.includes(PART[type] || type)).map(([type, size]) => ({ id: type, type, size, ...EXTRA[type]?.({}) }))
  return { phone: list('phone'), desk: list('desk') }
}

module.exports = { TYPES, cleanHomes, webAddress }
