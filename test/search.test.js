process.env.TZ = 'Europe/Brussels'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { finder } = require('../src/shared/search')
const { addDays, dayKey } = require('../src/shared/dates')
const { Store } = require('../src/core/store')
const { createService } = require('../src/core/service')

test('zoeken let niet op hoofdletters, accenten of volgorde', () => {
  assert.ok(finder('cafe jose')('Koffie met José', 'Café Central'))
  assert.ok(!finder('cafe thee')('Café Central'))
  assert.ok(!finder('  ')('Iets'))
})

test('afspraken en taken: van een reeks de eerstvolgende keer, wat komt voor wat was', async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-test-'))
  t.after(() => fs.rmSync(folder, { recursive: true }))
  const today = dayKey(new Date())
  const stamp = key => key.replaceAll('-', '')
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'UID:x', 'SUMMARY:Yoga in het park',
    `DTSTART;VALUE=DATE:${stamp(addDays(today, -30))}`, 'RRULE:FREQ=WEEKLY', 'END:VEVENT', 'END:VCALENDAR'
  ].join('\r\n')
  const store = new Store(folder)
  store.update({ calendars: [{ id: 'k', name: 'Sport', url: 'https://voorbeeld.be/zoek.ics' }] })
  const service = createService({ store, fetchImpl: async () => new Response(ics), secrets: {} })
  service.saveEvent({ title: 'Yogales', date: addDays(today, -10), start: '09:00', repeat: 'day', until: addDays(today, -5) })
  service.saveEvent({ title: 'Kapper', note: 'yoga verzetten', date: addDays(today, 40) })
  service.saveTasks([{ title: 'Mat kopen', steps: [{ title: 'Yogawinkel bellen' }] }, { title: 'Melk' }])

  const found = await service.search('YOGA')
  assert.deepEqual(found.events.map(e => e.title), ['Yoga in het park', 'Kapper', 'Yogales'])
  assert.ok(found.events[0].days[0] >= today && found.events[0].days[0] < addDays(today, 7))
  assert.equal(found.events[2].on, addDays(today, -5))
  assert.deepEqual(found.tasks.map(x => x.title), ['Mat kopen'])
  assert.deepEqual(await service.searchMail('yoga'), []) // geen mail gekoppeld
})
