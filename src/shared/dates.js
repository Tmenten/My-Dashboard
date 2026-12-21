// Dagen worden overal aangeduid als 'JJJJ-MM-DD' in lokale tijd.
const pad = n => String(n).padStart(2, '0')

function dayKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function fromKey(key, time = '00:00') {
  const [y, m, d] = key.split('-').map(Number)
  const [hh, mm] = time.split(':').map(Number)
  return new Date(y, m - 1, d, hh, mm)
}

function addDays(key, n) {
  const date = fromKey(key)
  date.setDate(date.getDate() + n)
  return dayKey(date)
}

function mondayOf(key) {
  const weekday = (fromKey(key).getDay() + 6) % 7
  return addDays(key, -weekday)
}

// Valt een afspraak (start/end in milliseconden) binnen [from, to)?
function overlaps(event, from, to) {
  if (event.start === event.end) return event.start >= from && event.start < to
  return event.start < to && event.end > from
}

// Valt een eigen afspraak op deze dag? Een herhaling op de 31e valt in korte maanden op de laatste dag.
function occursOn(form, key) {
  if (!form.repeat) return key === form.date
  if (key < form.date || (form.until && key > form.until) || form.skip?.includes(key)) return false
  const first = fromKey(form.date)
  const date = fromKey(key)
  const days = Math.round((date - first) / 86400000)
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()
  const sameDay = date.getDate() === Math.min(first.getDate(), last)
  switch (form.repeat) {
    case 'day': return true
    case 'workday': return date.getDay() % 6 !== 0
    case 'week': return days % 7 === 0
    case 'twoweeks': return days % 14 === 0
    case 'month': return sameDay
    case 'year': return sameDay && date.getMonth() === first.getMonth()
    default: return false
  }
}

// Hele dagen en eigen afspraken horen bij een datum en kloktijd, niet bij een tijdstip.
// Bereken ze daarom op het toestel dat ze toont: 9 uur blijft 9 uur, ook op reis.
function placeInZone(event) {
  if (event.form) {
    const { start, end } = event.form
    const date = event.on || event.form.date
    return {
      ...event,
      start: fromKey(date, start || '00:00').getTime(),
      end: (start ? fromKey(date, end || start) : fromKey(addDays(date, 1))).getTime()
    }
  }
  if (event.days) {
    const [first, last] = event.days
    return { ...event, start: fromKey(first).getTime(), end: fromKey(last).getTime() }
  }
  return event
}

function eventsOnDay(events, key) {
  const from = fromKey(key).getTime()
  const to = fromKey(addDays(key, 1)).getTime()
  return events
    .filter(e => overlaps(e, from, to))
    .sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start - b.start || a.title.localeCompare(b.title))
}

module.exports = { dayKey, fromKey, addDays, mondayOf, overlaps, occursOn, placeInZone, eventsOnDay }
