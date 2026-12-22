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

const SHORT = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo']
const NUMBERS = ['een', 'twee', 'drie', 'vier', 'vijf', 'zes', 'zeven', 'acht', 'negen', 'tien', 'elf', 'twaalf']
const PARTS = '(?:avond|namiddag|middag|voormiddag|ochtend|vroeg|nacht)'

// "om 3 uur" is in de namiddag, "om 8 uur" in de voormiddag. Een dagdeel ("morgenavond") gaat voor.
const afternoon = (hour, part) => (hour >= 1 && hour < 12 && (part ? /avond|middag/.test(part) && part !== 'voormiddag' : hour < 7) ? hour + 12 : hour)

// Schrijft gesproken tijden en dagen om, zodat de regels hieronder er één vorm van zien:
// "half drie" wordt 14:30, "morgenavond 8 uur" wordt morgen 20:00, "om drie uur" wordt om 15:00.
function plain(text) {
  let part = ''
  const keep = (found, day) => {
    part = found.toLowerCase()
    return day
  }
  let out = text
    .replace(new RegExp(String.raw`\b(morgen|overmorgen|${WEEKDAYS.join('|')})\s?(${PARTS})\b`, 'i'), (_, day, found) => keep(found, day))
    .replace(new RegExp(String.raw`\b(morgen|overmorgen|${WEEKDAYS.join('|')})\s+(\d{1,2}\s*u(?:ur)?)\s*$`, 'i'), '$1 om $2') // "kapper donderdag 4 uur"
    .replace(/\bvan(avond|namiddag|middag|voormiddag|ochtend|morgen|nacht)\b/i, (_, found) => keep(found, 'vandaag'))
  const word = value => (/^\d/.test(value) ? Number(value) : NUMBERS.indexOf(value.toLowerCase()) + 1)
  const N = String.raw`(\d{1,2}|${NUMBERS.join('|')})`
  out = out
    .replace(new RegExp(String.raw`\b(?:om\s+)?half\s+${N}\b(?:\s*uur\b)?`, 'i'), (all, n) => {
      const hour = word(n)
      return hour >= 1 && hour <= 12 ? `om ${afternoon((hour + 11) % 12 || 12, part)}:30` : all
    })
    .replace(new RegExp(String.raw`\b(?:om\s+)?kwart\s+(voor|over)\s+${N}\b(?:\s*uur\b)?`, 'i'), (all, side, n) => {
      const hour = word(n)
      if (hour < 1 || hour > 12) return all
      return side.toLowerCase() === 'over' ? `om ${afternoon(hour, part)}:15` : `om ${afternoon((hour + 11) % 12 || 12, part)}:45`
    })
    .replace(new RegExp(String.raw`\bom\s+(${NUMBERS.join('|')})(?:\s*uur)?\b`, 'i'), (_, n) => `om ${word(n)}`)
  return { out, part }
}

const HOUR = String.raw`(\d{1,2})(?:[:.uh](\d{2})(?!\d)|\s*(u(?:ur)?|h)(?![a-z]))?`
// "14.30" is een uur, "12.50 euro" of "versie 2.10" niet.
const isAmount = m =>
  /\d\.\d/.test(m[0]) &&
  (/^\s*(?:euro|eur|€|km|kg|%)/i.test(m.input.slice(m.index + m[0].length)) || /[€v]\s*$/i.test(m.input.slice(0, m.index)) || (!m[1] && Number(m[2]) < 7))
const TIMES = [
  // van 14 tot 15u, 14:00-15:30, 14u tot 15u
  [new RegExp(String.raw`(?<![\d/:.])(van\s+)?${HOUR}\s*(?:-|–|tot)\s*${HOUR}(?![\d/:])`, 'i'), (m, part) => {
    if (!m[1] && ![m[3], m[4], m[6], m[7]].some(Boolean)) return null // "2-3 broden" is geen tijd
    if (!m[1] && !m[3] && !m[4] && Number(m[2]) < 7) return null // "oefening 1 tot 5" ook niet
    let start = clock(m[3] ? m[2] : afternoon(Number(m[2]), part), m[3])
    let end = clock(m[6] ? m[5] : afternoon(Number(m[5]), part), m[6])
    if (start && end && end <= start && Number(m[5]) > Number(m[2])) [start, end] = [clock(m[2], m[3]), clock(m[5], m[6])]
    if (start && end && end <= start && Number(m[2]) >= 18) end = '23:59' // tot na middernacht
    return start && end && end > start ? { start, end } : null
  }],
  // om 14u30, 14:30, om 9
  [new RegExp(String.raw`(?<![\d/:.])(om\s+)?${HOUR}(?![\d/:])`, 'i'), (m, part) => {
    if (!m[1] && !m[3] && !m[4]) return null
    if (isAmount(m)) return null
    if (!m[1] && !m[3] && Number(m[2]) < 7 && !part) return null // "2 uur wandelen" is een duur
    const start = clock(m[3] && !part ? m[2] : afternoon(Number(m[2]), part), m[3])
    return start && { start }
  }]
]
// "elke maandag", "om de twee weken", "maandelijks"
const EVERY = [
  // "elke maandag en woensdag" worden twee reeksen
  [new RegExp(String.raw`\b(?:elke|iedere)\s+((?:${WEEKDAYS.join('|')})(?:(?:\s*,\s*|\s+en\s+)(?:elke\s+)?(?:${WEEKDAYS.join('|')}))*)\b`, 'i'), (m, today) => {
    const [date, ...also] = m[1]
      .toLowerCase()
      .split(/\s*,\s*|\s+en\s+/)
      .map(name => {
        const key = addDays(mondayOf(today), WEEKDAYS.indexOf(name.replace('elke ', '')))
        return key < today ? addDays(key, 7) : key
      })
      .sort()
    return { repeat: 'week', date, ...(also.length > 0 && { also }) }
  }],
  [/\b(?:(?:elke|iedere)\s+(?:werkdag|weekdag))\b/i, (m, today) => ({ repeat: 'workday', date: nextDay('workday', today, addDays(today, -1)) })],
  [/\bom de (?:(?:twee|2) weken|week)\b/i, () => ({ repeat: 'twoweeks' })],
  [/\b(?:(?:elke|iedere)\s+dag|dagelijks)\b/i, () => ({ repeat: 'day' })],
  [/\b(?:(?:elke|iedere)\s+week|wekelijks)\b/i, () => ({ repeat: 'week' })],
  [/\b(?:(?:elke|iedere)\s+maand|maandelijks)\b/i, () => ({ repeat: 'month' })],
  [/\b(?:(?:elk|ieder)\s+jaar|jaarlijks)\b/i, () => ({ repeat: 'year' })]
]
const LEAD = String.raw`(?:(?:op|tegen|voor)\s+)?`
const WEEKDAY = String.raw`(?:(?:${WEEKDAYS.join('|')}|${SHORT.join('|')})\.?,?\s+)?`
const ahead = (index, today) => {
  const key = addDays(mondayOf(today), index)
  return key > today ? key : addDays(key, 7)
}
const amount = value => (/^\d/.test(value) ? Number(value) : NUMBERS.indexOf(value.toLowerCase().replace('één', 'een')) + 1)
const DATES = [
  // Een datum gaat voor een weekdag: "woensdag 13 januari" is de dertiende.
  [new RegExp(String.raw`\b${LEAD}${WEEKDAY}(\d{1,2})\s+(${MONTHS.map(name => `${name}|${name.slice(0, 3)}`).join('|')}|mrt)\b(?:\s+(20\d{2})\b)?`, 'i'), (m, today) => {
    const name = m[2].toLowerCase()
    const month = name === 'mrt' ? 3 : MONTHS.findIndex(full => full.startsWith(name)) + 1
    return dateFrom(m[1], month, m[3], today)
  }],
  [new RegExp(String.raw`(?<![\d/])${LEAD}${WEEKDAY}(\d{1,2})\/(\d{1,2})(?:\/(20\d{2}))?(?![\d/])`, 'i'), (m, today) => dateFrom(m[1], Number(m[2]), m[3], today)],
  [new RegExp(String.raw`\b${LEAD}overmorgen\b`, 'i'), (m, today) => addDays(today, 2)],
  [new RegExp(String.raw`\b${LEAD}morgen\b`, 'i'), (m, today) => addDays(today, 1)],
  [/\bvandaag\b/i, (m, today) => today],
  [new RegExp(String.raw`\bover\s+(\d{1,2}|één|${NUMBERS.join('|')})\s+(dag|dagen|week|weken)\b`, 'i'), (m, today) => addDays(today, amount(m[1]) * (/^w/i.test(m[2]) ? 7 : 1))],
  [/\b(?:in\s+het|dit|het)\s+weekend\b/i, (m, today) => (addDays(mondayOf(today), 6) === today ? today : addDays(mondayOf(today), 5))],
  [/\bvolgend\s+weekend\b/i, (m, today) => addDays(mondayOf(today), 12)],
  [new RegExp(String.raw`\b${LEAD}(volgende\s+)?(${WEEKDAYS.join('|')})\b`, 'i'), (m, today) => {
    const index = WEEKDAYS.indexOf(m[2].toLowerCase())
    return m[1] ? addDays(mondayOf(today), 7 + index) : ahead(index, today)
  }],
  // "les di 8u30", "paper vr": alleen achteraan of voor een uur, anders zijn het gewone woorden
  [new RegExp(String.raw`(?<!\p{L})(?:(?:op|tegen)\s+)?(${SHORT.join('|')})(?=\s*$|\s+(?:om\s|van\s)?\d)`, 'iu'), (m, today) => ahead(SHORT.indexOf(m[1].toLowerCase()), today)],
  [/\bvolgende week\b/i, (m, today) => addDays(today, 7)]
]

const DAYS_EN = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
const MONTHS_EN = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const HOUR_EN = String.raw`(\d{1,2})(?:[:.](\d{2})(?!\d))?\s*(am|pm|h)?(?![a-z\d])`
const MONTH_EN = MONTHS_EN.map(name => `${name}|${name.slice(0, 3)}`).join('|')

// "3pm" is 15 uur. Zonder am of pm is "at 3" in de namiddag, en "at 9" in de voormiddag.
function clockEn(hour, minute, half, part) {
  let h = Number(hour)
  const mark = String(half || '').toLowerCase()
  if (mark === 'am' || mark === 'pm') {
    if (h < 1 || h > 12) return null
    h = (h % 12) + (mark === 'pm' ? 12 : 0)
  } else if (!mark && h > 0 && h < 12 && (part ? /noon|evening|night/.test(part) : !minute && h < 7)) h += 12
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
    [new RegExp(String.raw`(?<![\d/:])(at\s+)?${HOUR_EN}(?![/:])`, 'i'), (m, part) => {
      if (!m[1] && !m[3] && !m[4]) return null
      if (!m[1] && m[4]?.toLowerCase() === 'h') return null // "2h walk" is een duur
      const start = clockEn(m[2], m[3], m[4], part)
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
    [new RegExp(String.raw`\b(?:(?:on|by)\s+)?(?:(?:${DAYS_EN.join('|')}),?\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(${MONTH_EN})\b(?:\s+(20\d{2})\b)?`, 'i'), (m, today) => dateFrom(m[1], monthOf(m[2]), m[3], today)],
    [new RegExp(String.raw`\b(?:(?:on|by)\s+)?(?:(?:${DAYS_EN.join('|')}),?\s+)?(${MONTH_EN})\s+(\d{1,2})(?:st|nd|rd|th)?\b(?!:)(?:,?\s+(20\d{2})\b)?`, 'i'), (m, today) => dateFrom(m[2], monthOf(m[1]), m[3], today)],
    [new RegExp(String.raw`\bin\s+(\d{1,2}|an?|one|two|three)\s+(days?|weeks?)\b`, 'i'), (m, today) => addDays(today, (Number(m[1]) || { two: 2, three: 3 }[m[1].toLowerCase()] || 1) * (/^w/i.test(m[2]) ? 7 : 1))],
    [/\b(?:this|at the|on the)\s+weekend\b/i, (m, today) => (addDays(mondayOf(today), 6) === today ? today : addDays(mondayOf(today), 5))],
    [/\bday after tomorrow\b/i, (m, today) => addDays(today, 2)],
    [/\b(?:by\s+)?tomorrow\b/i, (m, today) => addDays(today, 1)],
    [/\btoday\b/i, (m, today) => today],
    [new RegExp(String.raw`\b(?:(?:on|by)\s+)?(next\s+)?(${DAYS_EN.join('|')})\b`, 'i'), (m, today) => {
      const index = DAYS_EN.indexOf(m[2].toLowerCase())
      return m[1] ? addDays(mondayOf(today), 7 + index) : upcoming(index, today)
    }],
    [/\bnext week\b/i, (m, today) => addDays(today, 7)],
    [/(?<![\d/])(?:on\s+)?(\d{1,2})\/(\d{1,2})(?:\/(20\d{2}))?(?![\d/])/i, (m, today) => dateFrom(m[1], Number(m[2]), m[3], today)]
  ]
}
// "tomorrow evening at 8" is 20 uur
function plainEn(text) {
  let part = ''
  const out = text
    .replace(new RegExp(String.raw`\b(tomorrow|${DAYS_EN.join('|')})\s+(morning|afternoon|evening|night)\b`, 'i'), (_, day, found) => {
      part = found.toLowerCase()
      return day
    })
    .replace(/\b(?:tonight|this\s+(morning|afternoon|evening))\b/i, (_, found) => {
      part = (found || 'evening').toLowerCase()
      return 'today'
    })
  return { out, part }
}
const RULES = { nl: { plain, times: TIMES, every: EVERY, dates: DATES }, en: { plain: plainEn, ...ENGLISH } }
const HAND_IN = { nl: /\b(?:inleveren|indienen|deadline|afgeven)\b/i, en: /\b(?:hand in|submit|deadline|due)\b/i }

function take(text, patterns, context) {
  for (const [pattern, read] of patterns) {
    for (const match of text.matchAll(new RegExp(pattern.source, `g${pattern.flags}`))) {
      const value = read(match, context)
      if (value) return [value, `${text.slice(0, match.index)} ${text.slice(match.index + match[0].length)}`]
    }
  }
  return [null, text]
}

// Leest "tandarts morgen 14u30" als titel, dag en tijd. Met een tijd is het een afspraak, zonder een taak.
// Zonder dag in de tekst geldt `day`; die mag leeg zijn voor een taak zonder datum.
function parseQuick(input, { day, today, duration }) {
  const rules = RULES[lang()]
  const { out, part } = rules.plain(String(input))
  const [every, without] = take(out, rules.every, today)
  const [named, rest] = take(without, rules.dates, today)
  const date = named || every?.date || (every && (day || today))
  const [times, left] = take(rest, rules.times, part)
  const title = left.replace(/\s+/g, ' ').replace(/^[\s,]+|[\s,]+$/g, '')
  if (!title) return null
  const name = title.charAt(0).toUpperCase() + title.slice(1)
  const repeat = every && { repeat: every.repeat, ...(every.also && !named && { also: every.also }) }
  if (!times) return { kind: 'task', title: name, date: date || day, ...repeat }
  // "verslag inleveren 23:59" is iets om af te krijgen, geen afspraak.
  if (times.start >= '23:00' && HAND_IN[lang()].test(title)) return { kind: 'task', title: `${name} (${times.start})`, date: date || day || today, ...repeat }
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
