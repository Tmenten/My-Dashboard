const test = require('node:test')
const assert = require('node:assert/strict')
const { parseQuick } = require('../src/shared/quick')
const { setLanguage } = require('../src/shared/i18n')

const today = '2026-12-21' // maandag
const read = (text, day = today) => {
  const r = parseQuick(text, { day, today, duration: 60 })
  return r && [r.title, r.date, r.start, r.end].filter(v => v !== undefined).join('|')
}

test('dag en tijd in gewone taal', () => {
  assert.equal(read('tandarts morgen 14u30'), 'Tandarts|2026-12-22|14:30|15:30')
  assert.equal(read('Overleg vrijdag van 9 tot 10u30'), 'Overleg|2026-12-25|09:00|10:30')
  assert.equal(read('eten op 24 december om 19 uur'), 'Eten|2026-12-24|19:00|20:00')
  assert.equal(read('sporten 18:00-19:15'), 'Sporten|2026-12-21|18:00|19:15')
  assert.equal(read('bellen om 9'), 'Bellen|2026-12-21|09:00|10:00')
  assert.equal(read('feest 31/12 23u30'), 'Feest|2026-12-31|23:30|23:59')
  assert.equal(read('maandag vergadering 10u'), 'Vergadering|2026-12-28|10:00|11:00')
  assert.equal(read('volgende vrijdag kapper 10u'), 'Kapper|2027-01-01|10:00|11:00')
})

test('een punt tussen uur en minuten mag ook', () => {
  const start = text => parseQuick(text, { day: today, today, duration: 60 }).start
  assert.equal(start('tandarts morgen 14.30'), '14:30')
  assert.equal(start('bel om 9.15'), '09:15')
  assert.equal(start('les van 8.30 tot 10.15'), '08:30')
  for (const text of ['boek 12.50 euro betalen', 'cadeau van €14.30', 'versie 2.10 nakijken', '10.5 km lopen']) assert.equal(start(text), undefined, text)
})

test('zonder tijd is het een taak', () => {
  assert.equal(read('melk kopen'), 'Melk kopen|2026-12-21')
  assert.equal(read('overmorgen auto wassen'), 'Auto wassen|2026-12-23')
  assert.equal(read('belasting 3 jan'), 'Belasting|2027-01-03')
  assert.equal(read('boek lezen', ''), 'Boek lezen|')
})

test('gewone getallen blijven in de titel', () => {
  assert.equal(read('2-3 broden kopen'), '2-3 broden kopen|2026-12-21')
  assert.equal(read('2 uur wandelen'), '2 uur wandelen|2026-12-21')
  assert.equal(read('30/2 test'), '30/2 test|2026-12-21')
  assert.equal(read('band 25:99'), 'Band 25:99|2026-12-21')
  assert.equal(read('morgen 14u'), null)
})

test('wat terugkomt, wordt een reeks', () => {
  const repeat = text => {
    const r = parseQuick(text, { day: '', today, duration: 60 })
    return [r.kind, r.title, r.date, r.repeat].join('|')
  }
  assert.equal(repeat('vuilnis buiten elke maandag'), 'task|Vuilnis buiten|2026-12-21|week')
  assert.equal(repeat('elke vrijdag yoga om 19u'), 'event|Yoga|2026-12-25|week')
  assert.equal(repeat('elke werkdag medicatie'), 'task|Medicatie|2026-12-21|workday')
  assert.equal(repeat('planten water geven om de twee weken'), 'task|Planten water geven|2026-12-21|twoweeks')
  assert.equal(repeat('huur betalen elke maand 1 januari'), 'task|Huur betalen|2027-01-01|month')
  assert.equal(repeat('wekelijks overleg woensdag 10u'), 'event|Overleg|2026-12-23|week')
  assert.equal(repeat('wekelijkse boodschappen'), 'task|Wekelijkse boodschappen||')
  assert.equal(repeat('elke deur schilderen'), 'task|Elke deur schilderen||')
})

test('Engels begrijpt hij ook', t => {
  setLanguage('en')
  t.after(() => setLanguage('nl'))
  assert.equal(read('dentist tomorrow 2:30pm'), 'Dentist|2026-12-22|14:30|15:30')
  assert.equal(read('meeting friday from 9 to 10:30'), 'Meeting|2026-12-25|09:00|10:30')
  assert.equal(read('call mum at 3'), 'Call mum|2026-12-21|15:00|16:00')
  assert.equal(read('standup 10-11am'), 'Standup|2026-12-21|10:00|11:00')
  assert.equal(read('lunch 11am to 1pm'), 'Lunch|2026-12-21|11:00|13:00')
  assert.equal(read('lunch from 11 to 1pm'), 'Lunch|2026-12-21|11:00|13:00')
  assert.equal(read('dinner on 24 december at 7pm'), 'Dinner|2026-12-24|19:00|20:00')
  assert.equal(read('party Dec 31st 11pm'), 'Party|2026-12-31|23:00|23:59')
  assert.equal(read('movie next friday 20:00'), 'Movie|2027-01-01|20:00|21:00')
  assert.equal(read('noon check 12pm'), 'Noon check|2026-12-21|12:00|13:00')
  assert.equal(read('2h walk', ''), '2h walk|')
  assert.equal(read('do laundry tomorrow'), 'Do laundry|2026-12-22')
  assert.equal(read('buy 2-3 breads', ''), 'Buy 2-3 breads|')
  assert.equal(parseQuick('bins every monday', { day: '', today, duration: 60 }).repeat, 'week')
  assert.equal(parseQuick('gym every other week', { day: '', today, duration: 60 }).repeat, 'twoweeks')
})
