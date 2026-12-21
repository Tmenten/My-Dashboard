const { addDays, fromKey, dayKey, mondayOf } = require('./dates')
const { nextDay } = require('./repeat')
const { lang } = require('./i18n')

const WEEKDAYS = ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag']
const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december']
const pad = n => String(n).padStart(2, '0')

function clock(hour, minute) {
  const h = Number(hour)
  const m = Number(minute || 0)
  return h < 24 && m < 60 ? `${pad(h)}:${pad(m)}` : null
}

function addMinutes(time, minutes) {
  const [h, m] = time.split(':').map(Number)
  const total = Math.min(h * 60 + m + minutes, 23 * 60 + 59) // een afspraak blijft binnen de dag
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`
}

function dateFrom(day, month, year, today) {
  const make = y => {
    const date = new Date(y, month - 1, day)
    return date.getMonth() === month - 1 && date.getDate() === Number(day) ? dayKey(date) : null
  }
  if (year) return make(Number(year))
  const thisYear = fromKey(today).getFullYear()
  const key = make(thisYear)
  return key && key < today ? make(thisYear + 1) : key
}

const HOUR = String.raw`(\d{1,2})(?:[:.uh](\d{2})(?!\d)|\s*(u(?:ur)?|h)(?![a-z]))?`
// "14.30" is een uur, "12.50 euro" of "versie 2.10" niet.
const isAmount = m => /\d\.\d/.test(m[0]) && (/^\s*(?:euro|eur|€|km|kg|%)/i.test(m.input.slice(m.index + m[0].length)) || /[€v]\s*$/i.test(m.input.slice(0, m.index)) || (!m[1] && Number(m[2]) < 7))
const TIMES = [
  // van 14 tot 15u, 14:00-15:30, 14u tot 15u
  [new RegExp(String.raw`(?<![\d/:.])(van\s+)?${HOUR}\s*(?:-|–|tot)\s*${HOUR}(?![\d/:])`, 'i'), m => {
    if (!m[1] && ![m[3], m[4], m[6], m[7]].some(Boolean)) return null // "2-3 broden" is geen tijd
    const start = clock(m[2], m[3])
    const end = clock(m[5], m[6])
    return start && end && end > start ? { start, end } : null
  }],
  // om 14u30, 14:30, om 9
  [new RegExp(String.raw`(?<![\d/:.])(om\s+)?${HOUR}(?![\d/:])`, 'i'), m => {
    if (!m[1] && !m[3] && !m[4]) return null
    if (isAmount(m)) return null
    if (!m[1] && !m[3] && Number(m[2]) < 7) return null // "2 uur wandelen" is een duur
    const start = clock(m[2], m[3])
    return start && { start }
  }]
]
// "elke maandag", "om de twee weken", "maandelijks"
const EVERY = [
  [new RegExp(String.raw`\b(?:elke|iedere)\s+(${WEEKDAYS.join('|')})\b`, 'i'), (m, today) => {
    const key = addDays(mondayOf(today), WEEKDAYS.indexOf(m[1].toLowerCase()))
    return { repeat: 'week', date: key < today ? addDays(key, 7) : key }
  }],
  [/\b(?:(?:elke|iedere)\s+(?:werkdag|weekdag))\b/i, (m, today) => ({ repeat: 'workday', date: nextDay('workday', today, addDays(today, -1)) })],
  [/\bom de (?:(?:twee|2) weken|week)\b/i, () => ({ repeat: 'twoweeks' })],
  [/\b(?:(?:elke|iedere)\s+dag|dagelijks)\b/i, () => ({ repeat: 'day' })],
  [/\b(?:(?:elke|iedere)\s+week|wekelijks)\b/i, () => ({ repeat: 'week' })],
  [/\b(?:(?:elke|iedere)\s+maand|maandelijks)\b/i, () => ({ repeat: 'month' })],
  [/\b(?:(?:elk|ieder)\s+jaar|jaarlijks)\b/i, () => ({ repeat: 'year' })]
]
const DATES = [
  [/\bovermorgen\b/i, (m, today) => addDays(today, 2)],
  [/\bmorgen\b/i, (m, today) => addDays(today, 1)],
  [/\bvandaag\b/i, (m, today) => today],
  [new RegExp(String.raw`\b(?:op\s+)?(volgende\s+)?(${WEEKDAYS.join('|')})\b`, 'i'), (m, today) => {
    const index = WEEKDAYS.indexOf(m[2].toLowerCase())
    if (m[1]) return addDays(mondayOf(today), 7 + index)
    const key = addDays(mondayOf(today), index)
    return key > today ? key : addDays(key, 7)
  }],
  [/\bvolgende week\b/i, (m, today) => addDays(today, 7)],
  [new RegExp(String.raw`\b(?:op\s+)?(\d{1,2})\s+(${MONTHS.map(name => `${name}|${name.slice(0, 3)}`).join('|')}|mrt)\b(?:\s+(20\d{2})\b)?`, 'i'), (m, today) => {
    const name = m[2].toLowerCase()
    const month = name === 'mrt' ? 3 : MONTHS.findIndex(full => full.startsWith(name)) + 1
    return dateFrom(m[1], month, m[3], today)
  }],
  [/(?<![\d/])(?:op\s+)?(\d{1,2})\/(\d{1,2})(?:\/(20\d{2}))?(?![\d/])/i, (m, today) => dateFrom(m[1], Number(m[2]), m[3], today)]
]

const DAYS_EN = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
const MONTHS_EN = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const HOUR_EN = String.raw`(\d{1,2})(?:[:.](\d{2})(?!\d))?\s*(am|pm|h)?(?![a-z\d])`
const MONTH_EN = MONTHS_EN.map(name => `${name}|${name.slice(0, 3)}`).join('|')

// "3pm" is 15 uur. Zonder am of pm is "at 3" in de namiddag, en "at 9" in de voormiddag.
function clockEn(hour, minute, half) {
  let h = Number(hour)
  const mark = String(half || '').toLowerCase()
  if (mark === 'am' || mark === 'pm') {
    if (h < 1 || h > 12) return null
    h = (h % 12) + (mark === 'pm' ? 12 : 0)
  } else if (!mark && !minute && h > 0 && h < 7) h += 12
  return clock(h, minute)
}
const upcoming = (index, today) => {
  const key = addDays(mondayOf(today), index)
  return key > today ? key : addDays(key, 7)
}
const monthOf = name => MONTHS_EN.findIndex(full => full.startsWith(name.toLowerCase())) + 1

const ENGLISH = {
  times: [
    // from 2 to 3pm, 14:00-15:30, 10am until 11
    [new RegExp(String.raw`(?<![\d/:])(from\s+)?${HOUR_EN}\s*(?:-|–|to|until|till)\s*${HOUR_EN}(?![/:])`, 'i'), m => {
      if (!m[1] && ![m[3], m[4], m[6], m[7]].some(Boolean)) return null
      const end = clockEn(m[5], m[6], m[7])
      let start = clockEn(m[2], m[3], m[4] || m[7])
      if (start && end && start >= end) start = clockEn(m[2], m[3], m[4])
      return start && end && end > start ? { start, end } : null
    }],
    [new RegExp(String.raw`(?<![\d/:])(at\s+)?${HOUR_EN}(?![/:])`, 'i'), m => {
      if (!m[1] && !m[3] && !m[4]) return null
      if (!m[1] && m[4]?.toLowerCase() === 'h') return null // "2h walk" is een duur
      const start = clockEn(m[2], m[3], m[4])
      return start && { start }
    }]
  ],
  every: [
    [new RegExp(String.raw`\bevery\s+(${DAYS_EN.join('|')})\b`, 'i'), (m, today) => {
      const key = addDays(mondayOf(today), DAYS_EN.indexOf(m[1].toLowerCase()))
      return { repeat: 'week', date: key < today ? addDays(key, 7) : key }
    }],
    [/\bevery\s+(?:weekday|workday)\b/i, (m, today) => ({ repeat: 'workday', date: nextDay('workday', today, addDays(today, -1)) })],
    [/\b(?:every\s+(?:other|second|two|2)\s+weeks?|fortnightly)\b/i, () => ({ repeat: 'twoweeks' })],
    [/\b(?:every\s+day|daily)\b/i, () => ({ repeat: 'day' })],
    [/\b(?:every\s+week|weekly)\b/i, () => ({ repeat: 'week' })],
    [/\b(?:every\s+month|monthly)\b/i, () => ({ repeat: 'month' })],
    [/\b(?:every\s+year|yearly|annually)\b/i, () => ({ repeat: 'year' })]
  ],
  dates: [
    [/\bday after tomorrow\b/i, (m, today) => addDays(today, 2)],
    [/\btomorrow\b/i, (m, today) => addDays(today, 1)],
    [/\btoday\b/i, (m, today) => today],
    [new RegExp(String.raw`\b(?:on\s+)?(next\s+)?(${DAYS_EN.join('|')})\b`, 'i'), (m, today) => {
      const index = DAYS_EN.indexOf(m[2].toLowerCase())
      return m[1] ? addDays(mondayOf(today), 7 + index) : upcoming(index, today)
    }],
    [/\bnext week\b/i, (m, today) => addDays(today, 7)],
    [new RegExp(String.raw`\b(?:on\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(${MONTH_EN})\b(?:\s+(20\d{2})\b)?`, 'i'), (m, today) => dateFrom(m[1], monthOf(m[2]), m[3], today)],
    [new RegExp(String.raw`\b(?:on\s+)?(${MONTH_EN})\s+(\d{1,2})(?:st|nd|rd|th)?\b(?!:)(?:,?\s+(20\d{2})\b)?`, 'i'), (m, today) => dateFrom(m[2], monthOf(m[1]), m[3], today)],
    [/(?<![\d/])(?:on\s+)?(\d{1,2})\/(\d{1,2})(?:\/(20\d{2}))?(?![\d/])/i, (m, today) => dateFrom(m[1], Number(m[2]), m[3], today)]
  ]
}
const RULES = { nl: { times: TIMES, every: EVERY, dates: DATES }, en: ENGLISH }

function take(text, patterns, today) {
  for (const [pattern, read] of patterns) {
    for (const match of text.matchAll(new RegExp(pattern.source, 'gi'))) {
      const value = read(match, today)
      if (value) return [value, `${text.slice(0, match.index)} ${text.slice(match.index + match[0].length)}`]
    }
  }
  return [null, text]
}

// Leest "tandarts morgen 14u30" als titel, dag en tijd. Met een tijd is het een afspraak, zonder een taak.
// Zonder dag in de tekst geldt `day`; die mag leeg zijn voor een taak zonder datum.
function parseQuick(input, { day, today, duration }) {
  const rules = RULES[lang()]
  const [every, without] = take(String(input), rules.every, today)
  const [named, rest] = take(without, rules.dates, today)
  const date = named || every?.date || (every && (day || today))
  const [times, left] = take(rest, rules.times)
  const title = left.replace(/\s+/g, ' ').replace(/^[\s,]+|[\s,]+$/g, '')
  if (!title) return null
  const name = title.charAt(0).toUpperCase() + title.slice(1)
  const repeat = every && { repeat: every.repeat }
  if (!times) return { kind: 'task', title: name, date: date || day, ...repeat }
  return {
    kind: 'event',
    title: name,
    date: date || day || today,
    start: times.start,
    end: times.end || addMinutes(times.start, duration),
    ...repeat
  }
}

module.exports = { parseQuick, addMinutes }
