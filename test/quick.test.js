const test = require('node:test')
const assert = require('node:assert/strict')
const { parseQuick } = require('../src/shared/quick')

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
