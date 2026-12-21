process.env.TZ = 'Europe/Amsterdam'
const test = require('node:test')
const assert = require('node:assert/strict')
const { addDays, mondayOf, eventsOnDay, fromKey, placeInZone } = require('../src/shared/dates')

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

test('eigen afspraken en hele dagen verschuiven niet in een andere tijdzone', t => {
  t.after(() => (process.env.TZ = 'Europe/Amsterdam'))
  for (const zone of ['Europe/Amsterdam', 'America/New_York', 'Asia/Tokyo']) {
    process.env.TZ = zone
    const events = [
      { title: 'Vroeg', allDay: false, form: { date: '2026-12-21', start: '00:00', end: '00:15' } },
      { title: 'Vrij', allDay: true, days: ['2026-12-21', '2026-12-22'], start: 0, end: 0 },
      { title: 'Kerstinkopen', allDay: true, form: { date: '2026-12-21', start: '', end: '' } }
    ].map(placeInZone)
    assert.equal(eventsOnDay(events, '2026-12-21').length, 3, zone)
    assert.equal(eventsOnDay(events, '2026-12-20').length + eventsOnDay(events, '2026-12-22').length, 0, zone)
    assert.equal(new Date(events[0].start).getHours(), 0)
  }
})

test('herhalende afspraken', () => {
  const { occursOn } = require('../src/shared/dates')
  const on = (form, ...keys) => keys.map(key => occursOn({ date: '2026-01-31', ...form }, key))
  assert.deepEqual(on({}, '2026-01-31', '2026-02-01'), [true, false])
  assert.deepEqual(on({ repeat: 'week' }, '2026-01-24', '2026-02-07', '2026-02-08', '2026-04-04'), [false, true, false, true])
  assert.deepEqual(on({ repeat: 'twoweeks' }, '2026-02-07', '2026-02-14'), [false, true])
  assert.deepEqual(on({ repeat: 'month' }, '2026-02-28', '2026-03-28', '2026-03-31'), [true, false, true])
  assert.deepEqual(on({ repeat: 'year' }, '2027-01-31', '2026-07-31'), [true, false])
  assert.deepEqual(on({ repeat: 'workday' }, '2026-02-01', '2026-02-02'), [false, true])
  assert.deepEqual(on({ repeat: 'day', until: '2026-02-02', skip: ['2026-02-01'] }, '2026-02-01', '2026-02-02', '2026-02-03'), [false, true, false])
})
