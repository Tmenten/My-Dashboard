process.env.TZ = 'Europe/Amsterdam'
const test = require('node:test')
const assert = require('node:assert/strict')
const { eventsFromIcs, getAgenda, findCalendar } = require('../src/core/calendar')
const { fromKey } = require('../src/shared/dates')

const ics = (...events) =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', 'X-WR-CALNAME:Werk', ...events.flat(), 'END:VCALENDAR'].join('\r\n')
const vevent = (uid, ...lines) => ['BEGIN:VEVENT', `UID:${uid}`, ...lines, 'END:VEVENT']
const between = (text, a, b) => eventsFromIcs(text, +fromKey(a), +fromKey(b)).sort((x, y) => x.start - y.start)
const newYork = [
  'BEGIN:VTIMEZONE', 'TZID:America/New_York',
  'BEGIN:STANDARD', 'DTSTART:19701101T020000', 'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU',
  'TZOFFSETFROM:-0400', 'TZOFFSETTO:-0500', 'END:STANDARD',
  'BEGIN:DAYLIGHT', 'DTSTART:19700308T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU',
  'TZOFFSETFROM:-0500', 'TZOFFSETTO:-0400', 'END:DAYLIGHT', 'END:VTIMEZONE'
]

test('tijden in UTC en andere tijdzones worden lokale tijd', () => {
  const text = ics(
    newYork,
    vevent('a', 'SUMMARY:UTC', 'DTSTART:20261221T090000Z', 'DTEND:20261221T100000Z'),
    vevent('b', 'SUMMARY:NY', 'DTSTART;TZID=America/New_York:20261221T090000', 'DTEND;TZID=America/New_York:20261221T100000')
  )
  const [utc, ny] = between(text, '2026-12-21', '2026-12-22')
  assert.equal(utc.start, +fromKey('2026-12-21', '10:00'))
  assert.equal(ny.start, +fromKey('2026-12-21', '15:00'))
})

test('hele dagen vallen op de juiste dag', () => {
  const text = ics(vevent('a', 'SUMMARY:Vrij', 'DTSTART;VALUE=DATE:20261224', 'DTEND;VALUE=DATE:20261226'))
  assert.equal(between(text, '2026-12-23', '2026-12-24').length, 0)
  assert.equal(between(text, '2026-12-25', '2026-12-26')[0].allDay, true)
  assert.equal(between(text, '2026-12-26', '2026-12-27').length, 0)
})

test('herhalingen volgen uitzonderingen, verplaatsingen en annuleringen', () => {
  const text = ics(
    vevent('w', 'SUMMARY:Overleg', 'DTSTART:20261207T090000Z', 'DTEND:20261207T093000Z', 'RRULE:FREQ=DAILY', 'EXDATE:20261222T090000Z'),
    // 5 januari is naar 23 december gehaald, dus ook buiten de gevraagde week gepland
    vevent('w', 'SUMMARY:Overleg verplaatst', 'RECURRENCE-ID:20270105T090000Z', 'DTSTART:20261223T130000Z', 'DTEND:20261223T133000Z'),
    vevent('w', 'SUMMARY:Overleg', 'STATUS:CANCELLED', 'RECURRENCE-ID:20261224T090000Z', 'DTSTART:20261224T090000Z', 'DTEND:20261224T093000Z')
  )
  const found = between(text, '2026-12-21', '2026-12-26').map(e => new Date(e.start).toISOString().slice(5, 13))
  assert.deepEqual(found, ['12-21T09', '12-23T09', '12-23T13', '12-25T09'])
  assert.equal(between(text, '2027-01-05', '2027-01-06').length, 0)
})

test('een kapotte agenda houdt eigen afspraken niet tegen', async () => {
  const agenda = await getAgenda(
    {
      localEvents: [{ id: '1', title: 'Tandarts', date: '2026-12-21', start: '09:00', end: '', location: '' }],
      calendars: [{ id: 'x', name: 'Werk', url: 'https://voorbeeld.nl/x.ics' }],
      fromDay: '2026-12-21',
      toDay: '2026-12-28'
    },
    async () => new Response('weg', { status: 404 })
  )
  assert.equal(agenda.events.length, 1)
  assert.match(agenda.errors[0].message, /404/)
})

test('een agenda koppelen leest de naam en accepteert webcal://', async () => {
  let asked
  const found = await findCalendar('webcal://voorbeeld.nl/x.ics', async url => {
    asked = url
    return new Response(ics())
  })
  assert.equal(asked, 'https://voorbeeld.nl/x.ics')
  assert.equal(found.name, 'Werk')
  await assert.rejects(findCalendar('voorbeeld.nl', async () => new Response('<html>')), /geen agenda/)
})
