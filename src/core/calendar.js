const { tr } = require('../shared/i18n')
const ICAL = require('ical.js').default || require('ical.js')
const { UserError } = require('./errors')
const { fetchText, parseUrl } = require('./fetch-text')
const { addDays, dayKey, fromKey, occursOn, overlaps, placeInZone } = require('../shared/dates')

const MAX_OCCURRENCES = 20000

function parseCalendar(text) {
  let root
  try {
    root = new ICAL.Component(ICAL.parse(text))
  } catch {
    root = null
  }
  if (Array.isArray(root)) root = root[0]
  if (!root || root.name !== 'vcalendar') throw new UserError(tr('Op dit adres staat geen agenda.'))
  return root
}

// Alle afspraken uit een iCal-agenda die binnen [from, to) vallen (milliseconden).
function eventsFromIcs(text, from, to, root = parseCalendar(text)) {
  for (const zone of root.getAllSubcomponents('vtimezone')) {
    ICAL.TimezoneService.register(zone)
  }

  const events = []
  const add = (event, startTime, endTime) => {
    const start = startTime.toJSDate().getTime()
    const end = Math.max(start, endTime.toJSDate().getTime())
    const item = {
      id: `${event.uid}-${start}`,
      uid: event.uid,
      title: event.summary || tr('Zonder titel'),
      location: event.location || '',
      start,
      end,
      allDay: startTime.isDate
    }
    if (item.allDay) item.days = [dayKey(new Date(start)), dayKey(new Date(end))]
    if (overlaps(item, from, to)) events.push(item)
  }

  const components = root.getAllSubcomponents('vevent').filter(c => c.getFirstProperty('dtstart'))
  const cancelled = c => String(c.getFirstPropertyValue('status')).toUpperCase() === 'CANCELLED'

  // Losse wijzigingen op een herhaling: die ene keer niet uit de reeks halen, maar uit de wijziging.
  const changed = new Set()
  for (const c of components) {
    const id = c.getFirstPropertyValue('recurrence-id')
    if (id) changed.add(`${c.getFirstPropertyValue('uid')}|${id.toJSDate().getTime()}`)
  }

  for (const component of components) {
    if (cancelled(component)) continue
    try {
      const event = new ICAL.Event(component, { exceptions: [] })
      if (event.isRecurrenceException() || !event.isRecurring()) {
        add(event, event.startDate, event.endDate)
        continue
      }
      const iterator = event.iterator()
      for (let i = 0; i < MAX_OCCURRENCES; i++) {
        const start = iterator.next()
        if (!start) break
        const ms = start.toJSDate().getTime()
        if (ms >= to) break
        if (changed.has(`${event.uid}|${ms}`)) continue
        const end = start.clone()
        end.addDuration(event.duration)
        add(event, start, end)
      }
    } catch {
      // Eén kapotte afspraak mag de rest van de agenda niet tegenhouden.
    }
  }
  return events
}

async function findCalendar(input, fetchImpl) {
  const url = parseUrl(input)
  const root = parseCalendar(await fetchText(url, fetchImpl))
  const name = root.getFirstPropertyValue('x-wr-calname')
  return { url, name: name ? String(name) : new URL(url).hostname }
}

const cache = new Map()
const MAX_RANGES = 8
const CACHE_MS = 5 * 60 * 1000

async function loadCalendar(url, fetchImpl, force) {
  const hit = cache.get(url)
  if (hit && !force && Date.now() - hit.at < CACHE_MS) return hit
  const text = await fetchText(url, fetchImpl)
  if (hit?.text === text) return Object.assign(hit, { at: Date.now() })
  const known = { text, root: parseCalendar(text), at: Date.now(), ranges: new Map() }
  cache.set(url, known)
  return known
}

// Een grote agenda uitrekenen duurt even, dus onthoud de laatste periodes.
function eventsIn(known, from, to) {
  const key = `${from}|${to}`
  if (!known.ranges.has(key)) known.ranges.set(key, eventsFromIcs(known.text, from, to, known.root))
  if (known.ranges.size > MAX_RANGES) known.ranges.delete(known.ranges.keys().next().value)
  return known.ranges.get(key)
}

const localToEvent = (item, on) =>
  placeInZone({
    title: item.title,
    location: item.location,
    key: `${item.id}-${on}`,
    allDay: !item.start,
    color: item.color ?? 0,
    form: item,
    on
  })

async function getAgenda({ localEvents, calendars, fromDay, toDay, force }, fetchImpl) {
  // Een dag extra aan beide kanten: het toestel kan in een andere tijdzone staan dan de server.
  const from = fromKey(addDays(fromDay, -1)).getTime()
  const to = fromKey(addDays(toDay, 1)).getTime()
  const errors = []
  const days = []
  for (let key = addDays(fromDay, -1); key <= toDay; key = addDays(key, 1)) days.push(key)
  const local = localEvents.flatMap(item => days.filter(key => occursOn(item, key)).map(key => localToEvent(item, key)))
  const remote = await Promise.all(
    calendars.map(async calendar => {
      try {
        let known
        try {
          known = await loadCalendar(calendar.url, fetchImpl, force)
        } catch (error) {
          errors.push({ name: calendar.name, message: error.message })
          known = cache.get(calendar.url) // laat de laatst bekende afspraken staan
        }
        if (!known) return []
        return eventsIn(known, from, to).map(e => ({
          ...e,
          key: `${calendar.id}-${e.id}`,
          calendar: calendar.name,
          color: calendar.color ?? 1
        }))
      } catch (error) {
        errors.push({ name: calendar.name, message: error.message })
        return []
      }
    })
  )
  return { events: [...local, ...remote.flat()], errors }
}

const MAX_FOUND = 40

// Van elke reeks de eerstvolgende keer, of anders de laatste. Wat komt staat voorop, daarna wat voorbij is.
function pickEvents(events, matches, now) {
  const found = new Map()
  for (const event of events) {
    if (!matches(event.title, event.location, event.form?.note)) continue
    const series = event.form ? event.form.id : `${event.calendar}|${event.uid}`
    const best = found.get(series)
    const [ahead, bestAhead] = [event.end >= now, best && best.end >= now]
    const better = !best || (ahead === bestAhead ? (ahead ? event.start < best.start : event.start > best.start) : ahead)
    if (better) found.set(series, event)
  }
  return [...found.values()]
    .sort((a, b) => {
      const [x, y] = [a.end >= now, b.end >= now]
      return x === y ? (x ? a.start - b.start : b.start - a.start) : Number(y) - Number(x)
    })
    .slice(0, MAX_FOUND)
}

module.exports = { pickEvents, getAgenda, findCalendar, eventsFromIcs }
