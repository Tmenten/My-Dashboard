process.env.TZ = 'Europe/Brussels'
const test = require('node:test')
const assert = require('node:assert/strict')
const { applyPlan, budget, dayPhase, leftovers, planDays, planned } = require('../src/shared/dayplan')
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
