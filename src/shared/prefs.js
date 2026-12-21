const { cleanHomes } = require('./widgets')

// Alles wat je zelf kunt instellen, met de beginwaarde voorop.
const SECTIONS = ['agenda', 'tasks', 'news', 'mail']
const CHOICES = {
  theme: ['auto', 'light', 'dark'],
  accent: ['blue', 'purple', 'green', 'orange', 'pink', 'graphite'],
  background: ['color', 'sunset', 'ocean', 'forest', 'calm'],
  textSize: ['normal', 'small', 'large'],
  agendaView: ['list', 'hours', 'week'],
  calendarView: ['month', 'week'],
  duration: [60, 15, 30, 45, 90, 120],
  dayStart: [7, 0, 5, 6, 8, 9, 10],
  dayEnd: [22, 17, 18, 19, 20, 21, 23, 24],
  refresh: [10, 5, 30, 60],
  mailCount: [25, 50, 100]
}
const SWITCHES = { solid: false, markRead: true, mailImages: true, newsImages: true, newsSummaries: true }
const TEXTS = { name: 40, newsHide: 300 }

// Maakt van opgeslagen of ingestuurde voorkeuren altijd een volledige, geldige set.
function cleanPrefs(input) {
  const given = input && typeof input === 'object' ? input : {}
  const prefs = {}
  for (const [key, values] of Object.entries(CHOICES)) prefs[key] = values.includes(given[key]) ? given[key] : values[0]
  for (const [key, start] of Object.entries(SWITCHES)) prefs[key] = typeof given[key] === 'boolean' ? given[key] : start
  for (const [key, max] of Object.entries(TEXTS)) prefs[key] = typeof given[key] === 'string' ? given[key].slice(0, max) : ''

  const listed = (Array.isArray(given.sections) ? given.sections : []).filter(s => SECTIONS.includes(s?.id))
  const order = [...new Set([...listed.map(s => s.id), ...SECTIONS])]
  prefs.sections = order.map(id => ({ id, on: listed.find(s => s.id === id)?.on !== false }))
  if (!prefs.sections.some(s => s.on)) prefs.sections[0].on = true
  prefs.homes = cleanHomes(given.homes, prefs.sections.filter(s => !s.on).map(s => s.id))
  return prefs
}

module.exports = { CHOICES, cleanPrefs }
