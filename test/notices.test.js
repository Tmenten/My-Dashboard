process.env.TZ = 'Europe/Brussels'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { createNotifier, dueNotices } = require('../src/core/notices')
const { createService } = require('../src/core/service')
const { Store } = require('../src/core/store')
const { cleanPrefs } = require('../src/shared/prefs')
const { fromKey } = require('../src/shared/dates')

const at = time => +fromKey('2026-12-22', time)
const event = (title, time, more) => ({ key: title, title, start: at(time), end: at(time) + 3600000, location: '', ...more })
const due = (now, more = {}, prefs = {}) =>
  dueNotices({ events: [], tasks: [], exams: [], sessions: [], timer: null, since: at(now) - 5000, now: at(now), ...more, prefs: cleanPrefs(prefs) })

test('een afspraak meldt zich één keer, zoveel minuten vooraf', () => {
  const events = [event('Tandarts', '14:00', { location: 'Markt 1' }), event('Vrij', '14:00', { allDay: true })]
  assert.deepEqual(due('13:50', { events }), [{ tag: 'event-Tandarts', title: 'Tandarts', body: 'Over 10 min, om 14:00\nMarkt 1', page: 'agenda' }])
  assert.deepEqual(due('13:51', { events }), [])
  assert.deepEqual(due('13:50', { events }, { noticeEvents: 0 }), [])
  assert.equal(due('13:30', { events }, { noticeEvents: 30 }).length, 1)
  const [hidden] = due('13:50', { events }, { noticeDetails: false })
  assert.ok(!JSON.stringify([hidden.title, hidden.body]).match(/Tandarts|Markt/))
})

test('ochtend en avond vertellen wat telt', () => {
  const tasks = [
    { id: 'a', title: 'Brief', date: '2026-12-22', done: '', important: false },
    { id: 'b', title: 'Bellen', date: '2026-12-20', done: '', important: false, top: '2026-12-22', rank: 1 },
    { id: 'c', title: 'Klaar', date: '2026-12-22', done: '2026-12-22', important: false }
  ]
  const exams = [{ title: 'Biologie', date: '2026-12-25' }]
  const events = [event('Les', '09:00'), event('Sport', '18:00')]
  const [start] = due('08:00', { tasks, exams, events })
  assert.equal(start.body, '2 afspraken, eerst Les om 09:00. 2 taken. Begin met Bellen. Nog 3 dagen tot Biologie.')
  assert.equal(start.page, 'plan')
  assert.equal(due('08:00')[0].body, 'Je dag is nog leeg. Wat wil je af krijgen?')
  const sessions = [{ day: '2026-12-22', minutes: 85 }]
  assert.equal(due('21:00', { tasks, sessions })[0].body, '1 taak af en 1 u 25 gefocust. Nog 2 taken open. Zet ze klaar voor morgen.')
  assert.deepEqual(due('21:00', {}, { closedDay: '2026-12-22' }), []) // al afgesloten
  assert.deepEqual([...due('08:00', {}, { noticeMorning: '' }), ...due('21:00', {}, { noticeEvening: '' })], [])
})

test('het einde van een sessie en van een pauze', () => {
  const timer = { phase: 'done', was: 'focus', ran: 25 * 60000, title: 'H4', endedAt: at('10:25') }
  assert.equal(due('10:25', { timer })[0].body, 'Je werkte 25 min aan H4.')
  assert.equal(due('10:25', { timer: { ...timer, was: 'break' } })[0].title, 'Je pauze is voorbij')
  assert.deepEqual(due('10:26', { timer }), [])
  assert.deepEqual(due('10:25', { timer }, { noticeFocus: false }), [])
})

test('elk toestel krijgt een melding één keer, ook na een herstart, en verdwenen toestellen vallen weg', async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-test-'))
  t.after(() => fs.rmSync(folder, { recursive: true }))
  const store = new Store(folder)
  let now = at('13:49')
  const sent = []
  let fail = false
  const make = () => {
    const notifier = createNotifier({
      store,
      publicKey: () => 'sleutel',
      clock: () => now,
      send: async (device, notice) => {
        if (device.name === 'weg') return false
        if (fail) throw new Error('stuk')
        sent.push(`${device.name}: ${notice.title}`)
        return true
      }
    })
    return { notifier, service: createService({ store, fetchImpl: fetch, secrets: {}, notifier }) }
  }
  let { notifier, service } = make()
  service.saveEvent({ title: 'Tandarts', date: '2026-12-22', start: '14:00', end: '14:30' })
  const subscription = endpoint => ({ endpoint, keys: { p256dh: 'p', auth: 'a' } })
  const phone = service.addDevice({ name: 'iPhone', subscription: subscription('https://push.example/1') })
  service.addDevice({ name: 'weg', subscription: subscription('https://push.example/2') })
  assert.equal(service.addDevice({ name: 'iPhone', subscription: subscription('https://push.example/1') }).devices.length, 2) // niet dubbel
  assert.throws(() => service.addDevice({ name: 'x', subscription: subscription('http://intern/') }), /geen meldingen/)

  await notifier.tick(service)
  now = at('13:50')
  await notifier.tick(service)
  now += 5000
  await notifier.tick(service)
  assert.deepEqual(sent, ['iPhone: Tandarts'])
  assert.deepEqual(service.notices().devices.map(d => d.name), ['iPhone'])
  ;({ notifier, service } = make())
  await notifier.tick(service)
  assert.equal(sent.length, 1)

  // Stond de computer lang uit, dan komen oude meldingen niet alsnog.
  now = at('23:00')
  await notifier.tick(service)
  assert.equal(sent.length, 1)

  await assert.rejects(service.testNotice(phone.id), /geen meldingen meer/) // vervangen door de nieuwe aanmelding
  assert.equal(await service.testNotice(service.notices().devices[0].id), true)

  // Een afspraak van daarnet telt meteen, en een gewiste niet meer.
  now = at('15:00') - 1000
  await notifier.tick(service)
  service.saveEvent({ title: 'Snel', date: '2026-12-22', start: '15:10', end: '15:20' })
  const gone = service.saveEvent({ title: 'Gewist', date: '2026-12-22', start: '15:10', end: '15:20' })
  service.deleteEvent(gone.id)
  now += 2000
  await notifier.tick(service)
  assert.deepEqual(sent.slice(-1), ['iPhone: Snel'])

  fail = true
  await assert.rejects(service.testNotice(service.notices().devices[0].id), /kon niet weg/)
  assert.ok(!JSON.stringify(service.exportData()).includes('push.example'))
  assert.ok(!JSON.stringify(service.notices()).includes('push.example'))
})
