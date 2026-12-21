process.env.TZ = 'Europe/Amsterdam'
const test = require('node:test')
const assert = require('node:assert/strict')
const { addDays, mondayOf, eventsOnDay, fromKey } = require('../src/shared/dates')

test('dagen tellen gaat goed bij jaarwisseling en zomertijd', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
  assert.equal(addDays('2026-03-28', 1), '2026-03-29')
  assert.equal(addDays('2026-10-25', 1), '2026-10-26')
})

test('de week begint op maandag', () => {
  assert.equal(mondayOf('2026-12-27'), '2026-12-21') // zondag
  assert.equal(mondayOf('2026-12-21'), '2026-12-21')
})

test('een afspraak tot middernacht hoort niet bij de volgende dag', () => {
  const late = { title: 'Laat', start: +fromKey('2026-12-21', '22:00'), end: +fromKey('2026-12-22'), allDay: false }
  assert.equal(eventsOnDay([late], '2026-12-21').length, 1)
  assert.equal(eventsOnDay([late], '2026-12-22').length, 0)
})
