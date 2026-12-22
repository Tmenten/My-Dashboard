process.env.TZ = 'Europe/Brussels'
const test = require('node:test')
const assert = require('node:assert/strict')
const { MINUTE, startTimer, pause, resume, extend, settle, spent, left, endsAt, logOf, breakAfter, duration, clock } = require('../src/shared/focus')
const { freeSlots, findSlot, currentMoment } = require('../src/shared/slots')
const { fromKey } = require('../src/shared/dates')

const T = +fromKey('2026-12-21', '09:00')
const at = minutes => T + minutes * MINUTE
const focus = (more = {}) => startTimer({ phase: 'focus', minutes: 25, title: 'H4', task: 't', subject: 's', ...more }, T)

test('pauzeren telt niet mee, en de eindtijd schuift op', () => {
  let timer = pause(focus(), at(10))
  assert.equal(left(timer, at(60)), 15 * MINUTE)
  assert.equal(endsAt(timer), null)
  timer = resume(timer, at(20))
  assert.equal(endsAt(timer), at(35))
  assert.equal(spent(timer, at(25)), 15 * MINUTE)
  assert.equal(endsAt(extend(timer, 5)), at(40))
  assert.equal(pause(pause(focus(), at(10)), at(20)).ran, 10 * MINUTE) // twee keer pauzeren verandert niets
})

test('een sessie sluit zichzelf af op het juiste moment, ook als niemand kijkt', () => {
  assert.deepEqual(settle(focus(), at(24)), { timer: focus(), log: null })
  const { timer, log } = settle(focus(), at(300))
  assert.deepEqual([timer.phase, timer.was, timer.endedAt], ['done', 'focus', at(25)])
  assert.deepEqual(log, { start: T, day: '2026-12-21', minutes: 25, task: 't', title: 'H4', subject: 's' })
  assert.equal(settle(timer, at(301)).log, null) // telt maar één keer
  assert.equal(settle(startTimer({ phase: 'break', minutes: 5 }, T), at(6)).log, null)
})

test('zonder einde loopt tot vier uur, en vergeten pauzes ruimen zich op', () => {
  const open = focus({ minutes: 0 })
  assert.equal(left(open, at(90)), null)
  assert.equal(logOf(open, at(90)).minutes, 90)
  assert.equal(settle(open, at(600)).log.minutes, 240)
  const paused = pause(focus(), at(10))
  assert.equal(settle(paused, at(600)).timer, paused)
  assert.deepEqual([settle(paused, at(800)).timer, settle(paused, at(800)).log.minutes], [null, 10])
  assert.equal(logOf(focus(), T + 20000), null) // te kort om te tellen
})

test('pauzes en weergave', () => {
  const prefs = { focusRounds: 4, breakMinutes: 5, longBreakMinutes: 15 }
  assert.deepEqual([1, 3, 4, 8].map(n => breakAfter(n, prefs)), [5, 5, 15, 15])
  const auto = { ...prefs, breakMinutes: 0 }
  assert.deepEqual([25, 50, 90].map(n => breakAfter(1, auto, n)), [5, 10, 15])
  assert.deepEqual([45, 60, 95].map(duration), ['45 min', '1 u', '1 u 35'])
  assert.deepEqual([clock(25 * MINUTE), clock(59001), clock(65 * MINUTE), clock(59900, true)], ['25:00', '1:00', '1:05:00', '0:59'])
})

test('vrije momenten zitten tussen je afspraken', () => {
  const event = (from, to, more) => ({ title: 'x', start: +fromKey('2026-12-21', from), end: +fromKey('2026-12-21', to), ...more })
  const events = [event('10:00', '12:00'), event('11:00', '11:30'), event('13:00', '14:00'), event('00:00', '23:59', { allDay: true })]
  const options = { now: at(2), minutes: 60, dayStart: 8, dayEnd: 16 }
  const hours = list => list.map(slot => slot.map(ms => new Date(ms).toTimeString().slice(0, 5)).join('-'))
  assert.deepEqual(hours(freeSlots(events, '2026-12-21', { ...options, minutes: 30 })), ['09:05-10:00', '12:00-13:00', '14:00-16:00'])
  assert.deepEqual(findSlot(events, '2026-12-21', options), { date: '2026-12-21', start: '12:00' })
  assert.deepEqual(findSlot(events, '2026-12-21', { ...options, minutes: 180 }), { date: '2026-12-22', start: '08:00' })
  assert.equal(findSlot(events, '2026-12-21', { ...options, minutes: 900 }), null)
  const { busy, next } = currentMoment(events, +fromKey('2026-12-21', '12:30'))
  assert.deepEqual([busy, next.start], [null, events[2].start])
})

test('de server bewaart de timer en het logboek, en telt niets dubbel', t => {
  const fs = require('node:fs')
  const folder = fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'dashboard-test-'))
  t.after(() => fs.rmSync(folder, { recursive: true }))
  const { Store } = require('../src/core/store')
  const { focusMethods } = require('../src/core/focus')
  let now = T
  const make = () => focusMethods(new Store(folder), () => now)
  const service = make()
  service.startFocus({ minutes: 25, title: 'H4', task: 't', subject: 's' })
  now = at(10)
  service.focusAction({ action: 'pause' })
  service.focusAction({ action: 'pause' })
  now = at(30)
  service.focusAction({ action: 'resume' })
  now = at(44)
  assert.equal(service.focus().timer.phase, 'focus')
  now = at(90)
  const later = make() // na een herstart van de server
  assert.deepEqual([later.focus().timer.phase, later.focus().today], ['done', 25])
  later.startFocus({ phase: 'break', minutes: 5 })
  assert.equal(later.focus().today, 25)
  now = at(92)
  later.startFocus({ minutes: 50, title: 'Verslag' })
  now = at(100)
  later.startFocus({ minutes: 50, title: 'Iets anders' }) // de vorige telt mee tot nu
  assert.equal(later.focus().today, 33)
  assert.equal(later.focusAction({ action: 'stop' }).timer, null)
  assert.deepEqual(later.study().sessions.map(s => [s.title, s.minutes]), [['H4', 25], ['Verslag', 8]])
  assert.equal(later.deleteSession(T).sessions.length, 1)
  assert.equal(later.focusAction({ action: 'pause' }).timer, null)
  assert.throws(() => later.startFocus({ minutes: 1000 }), /vier uur/)

  const subject = later.saveSubject({ name: ' Biologie ', color: 2 })
  assert.deepEqual([subject.name, later.study().subjects.length], ['Biologie', 1])
  later.saveSubject({ ...subject, name: 'Bio' })
  assert.deepEqual(later.study().subjects.map(s => s.name), ['Bio'])
  assert.throws(() => later.saveExam({ title: 'Examen' }), /dag/)
  assert.deepEqual(later.saveExam({ title: 'Examen', date: '2027-01-15', weekdays: [0, 9, 4] }).weekdays, [0, 4])
})
