const { cleanSenders } = require('./mail-kind')
const { cleanHomes } = require('./widgets')

// Alles wat je zelf kunt instellen, met de beginwaarde voorop.
const SECTIONS = ['agenda', 'tasks', 'focus', 'mail', 'news']
const OLD_ORDER = 'agenda,tasks,news,mail'
const CHOICES = {
  language: ['nl', 'en'],
  theme: ['auto', 'light', 'dark'],
  accent: ['blue', 'purple', 'green', 'orange', 'pink', 'graphite'],
  background: ['color', 'sunset', 'ocean', 'forest', 'calm'],
  textSize: ['normal', 'small', 'large'],
  agendaView: ['list', 'hours', 'week'],
  calendarView: ['month', 'week'],
  duration: [60, 15, 30, 45, 90, 120],
  dayStart: [7, 0, 5, 6, 8, 9, 10],
  workStart: [9, 5, 6, 7, 8, 10, 11, 12, 13, 14, 16, 18], // zo laat begin je op zijn vroegst met een taak
  dayEnd: [22, 17, 18, 19, 20, 21, 23, 24],
  focusMinutes: [25, 15, 20, 30, 40, 45, 50, 60, 90],
  breakMinutes: [0, 3, 5, 10, 15, 20], // 0: automatisch
  longBreakMinutes: [15, 10, 20, 30],
  focusRounds: [4, 2, 3, 5, 6],
  dailyGoal: [120, 30, 60, 90, 180, 240, 300, 360],
  focusSound: ['off', 'noise', 'rain', 'waves'],
  noticeEvents: [10, 0, 5, 15, 30, 60], // minuten vooraf, 0 is uit
  noticeMorning: ['08:00', '', '06:00', '06:30', '07:00', '07:30', '08:30', '09:00', '10:00'],
  noticeEvening: ['21:00', '', '17:00', '18:00', '19:00', '20:00', '22:00', '23:00'],
  refresh: [10, 5, 30, 60],
  mailCount: [25, 50, 100]
}
const SWITCHES = { welcomed: false, solid: false, markRead: true, mailImages: true, mailGroups: true, newsImages: true, newsSummaries: true, nowCard: true, calmFocus: true, planBlocks: false, quizFlip: false, quizType: false, focusChime: true, noticeFocus: true, noticeDetails: true }
const TEXTS = { name: 40, newsHide: 300, plannedDay: 10, closedDay: 10 }

// Maakt van opgeslagen of ingestuurde voorkeuren altijd een volledige, geldige set.
function cleanPrefs(input) {
  const given = input && typeof input === 'object' ? input : {}
  const prefs = {}
  for (const [key, values] of Object.entries(CHOICES)) prefs[key] = values.includes(given[key]) ? given[key] : values[0]
  for (const [key, start] of Object.entries(SWITCHES)) prefs[key] = typeof given[key] === 'boolean' ? given[key] : start
  for (const [key, max] of Object.entries(TEXTS)) prefs[key] = typeof given[key] === 'string' ? given[key].slice(0, max) : ''

  prefs.mailSenders = cleanSenders(given.mailSenders)

  const listed = (Array.isArray(given.sections) ? given.sections : []).filter(s => SECTIONS.includes(s?.id))
  // Wie de volgorde nooit veranderde, krijgt de nieuwe. Bij een eigen volgorde komt Focus na Taken.
  const known = listed.map(s => s.id)
  if (known.join() === OLD_ORDER) known.length = 0
  else if (known.includes('tasks') && !known.includes('focus')) known.splice(known.indexOf('tasks') + 1, 0, 'focus')
  const order = [...new Set([...known, ...SECTIONS])]
  prefs.sections = order.map(id => ({ id, on: listed.find(s => s.id === id)?.on !== false }))
  if (!prefs.sections.some(s => s.on)) prefs.sections[0].on = true
  prefs.homes = cleanHomes(given.homes, prefs.sections.filter(s => !s.on).map(s => s.id))
  return prefs
}

module.exports = { CHOICES, cleanPrefs }
