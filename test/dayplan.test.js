process.env.TZ = 'Europe/Brussels'
const test = require('node:test')
const assert = require('node:assert/strict')
const { catchUp, applyPlan, budget, dayPhase, leftovers, placeTasks, planDays, planned } = require('../src/shared/dayplan')
const { fromKey } = require('../src/shared/dates')
const { groupTasks, nextTask } = require('../src/shared/tasks')

const DAY = '2026-12-22'
const task = (id, date, more) => ({ id, title: id, date, done: '', important: false, ...more })

test('de dag loopt van plannen tot afsluiten', () => {
  const phase = (time, prefs = {}) => dayPhase(fromKey(DAY, time), prefs)
  assert.equal(phase('03:00'), 'night')
  assert.equal(phase('08:00'), 'morning')
  assert.equal(phase('08:00', { plannedDay: DAY }), 'day')
  assert.equal(phase('18:00', { plannedDay: DAY }), 'evening')
  assert.equal(phase('18:00', { closedDay: DAY }), 'closed')
  assert.equal(phase('08:00', { closedDay: DAY }), 'morning')
  assert.deepEqual(planDays('close', fromKey(DAY, '23:00')), { from: DAY, target: '2026-12-23' })
  assert.deepEqual(planDays('close', fromKey(DAY, '00:30')), { from: '2026-12-21', target: DAY }) // na middernacht
  assert.deepEqual(planDays('plan', fromKey(DAY, '09:00')), { from: DAY, target: DAY })
})

test('je plan verschuift wat bleef liggen en zet je keuzes vooraan', () => {
  const tasks = [
    task('oud', '2026-12-20'),
    task('later', '2026-12-21'),
    task('weg', '2026-12-19', { repeat: 'week', since: '2026-12-19' }),
    task('vandaag', DAY, { important: true }),
    task('eerst', DAY),
    task('vorige keuze', DAY, { top: DAY, rank: 1 }),
    task('klaar', '2026-12-20', { done: '2026-12-21' })
  ]
  assert.deepEqual(leftovers(tasks, DAY).map(t => t.id), ['weg', 'oud', 'later'])
  const moves = { later: '2026-12-23', weg: '' }
  assert.deepEqual(planned(tasks, DAY, moves).map(t => t.id), ['vorige keuze', 'vandaag', 'oud', 'eerst'])
  const saved = applyPlan(tasks, DAY, { moves, picks: ['eerst', 'oud'] })
  assert.deepEqual(saved.map(t => [t.id, t.date, t.rank]), [['oud', DAY, 2], ['later', '2026-12-23', undefined], ['weg', '', undefined], ['eerst', DAY, 1], ['vorige keuze', DAY, undefined]])
  assert.equal(saved[2].repeat, undefined)
  const after = tasks.map(t => saved.find(s => s.id === t.id) || t)
  assert.deepEqual(groupTasks(after, DAY).today.map(t => t.id), ['eerst', 'oud', 'vandaag', 'vorige keuze'])
  assert.equal(nextTask(task('a', DAY, { repeat: 'day', since: DAY, top: DAY, rank: 1 }), DAY).top, undefined)
})

test('past het werk in de dag?', () => {
  const at = time => +fromKey(DAY, time)
  const events = [{ start: at('10:00'), end: at('12:00'), title: 'Les' }]
  const prefs = { focusMinutes: 25, dayStart: 9, dayEnd: 14 }
  assert.deepEqual(budget([task('a', DAY, { minutes: 60 }), task('b', DAY)], events, DAY, at('08:00'), prefs), { work: 85, free: 180, guessed: true })
  assert.equal(budget([], events, DAY, at('15:00'), prefs).free, 0)
})

test('je keuzes krijgen een plek rond je afspraken', () => {
  const at = time => +fromKey(DAY, time)
  const prefs = { focusMinutes: 25, breakMinutes: 5, dayStart: 9, dayEnd: 14 }
  const events = [{ start: at('10:00'), end: at('12:00'), title: 'Les' }, { start: at('12:30'), end: at('13:00'), title: 'c' }]
  const tasks = [task('a', DAY, { minutes: 50 }), task('b', DAY), task('c', DAY), task('d', DAY, { minutes: 60 })]
  assert.deepEqual(placeTasks(tasks, events, DAY, at('08:00'), prefs), {
    a: { start: '09:00', end: '09:50' },
    b: { start: '12:00', end: '12:25' },
    c: { start: '12:30', end: '13:00', there: true },
    d: { start: '13:00', end: '14:00' }
  })
  assert.deepEqual(placeTasks([tasks[1]], [], DAY, at('23:31'), { ...prefs, dayEnd: 24 }), { b: { start: '23:35', end: '23:59' } })
  assert.equal(placeTasks([tasks[1]], [], DAY, at('07:00'), { ...prefs, dayStart: 7, workStart: 11 }).b.start, '11:00')
  // Twee keer dezelfde naam, en een blok laat op de dag houdt de rest niet tegen
  const late = [{ start: at('13:00'), end: at('13:50'), title: 'a' }]
  assert.deepEqual(placeTasks([tasks[0], { ...tasks[1], title: 'a' }], late, DAY, at('08:00'), prefs), {
    a: { start: '13:00', end: '13:50', there: true },
    b: { start: '09:00', end: '09:25' }
  })
})

test('loop je achter, dan schuiven de open blokken op vanaf nu', () => {
  const at = time => +fromKey(DAY, time)
  const prefs = { focusMinutes: 25, breakMinutes: 5, dayStart: 9, dayEnd: 14, workStart: 9 }
  const block = (id, from, to) => ({ title: id, start: at(from), end: at(to), form: { id: `blok-${id}`, task: id, start: from } })
  const events = [block('a', '09:00', '09:50'), block('b', '10:00', '11:00'), block('klaar', '09:00', '09:30'), { title: 'Les', start: at('11:00'), end: at('12:00') }, block('c', '12:00', '13:30')]
  const tasks = [task('a', DAY), task('b', DAY), task('c', DAY), task('klaar', DAY, { done: DAY })]
  assert.equal(catchUp(tasks, events, at('09:05'), prefs), null)
  const { moves, lost } = catchUp(tasks, events, at('10:05'), prefs)
  assert.deepEqual(moves.map(m => [m.event.title, m.start, m.end]), [['a', '10:05', '10:55'], ['b', '12:00', '13:00']])
  assert.deepEqual(lost.map(e => e.title), ['c'])
  const evening = catchUp(tasks, [block('a', '09:00', '09:30'), block('b', '13:00', '13:30')], at('09:15'), prefs)
  assert.deepEqual(evening.moves.map(m => [m.event.title, m.start]), [['a', '09:15']]) // wat later staat, blijft staan
  const done = { ...block('a', '09:00', '09:30') }
  assert.equal(placeTasks([tasks[0]], [done], DAY, at('12:00'), prefs).a.start, '12:00') // een blok dat voorbij is, telt niet
})
