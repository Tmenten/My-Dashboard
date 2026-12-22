const test = require('node:test')
const assert = require('node:assert/strict')
const { nextDay } = require('../src/shared/repeat')
const { nextTask, toggleTask, stepsDone } = require('../src/shared/tasks')
const { cleanTask } = require('../src/core/events')

const make = input => ({ id: 'a', ...cleanTask({ title: 'Vuilnis', ...input }) })

test('de volgende dag van een reeks', () => {
  assert.equal(nextDay('week', '2026-12-21', '2026-12-21'), '2026-12-28')
  assert.equal(nextDay('twoweeks', '2026-12-21', '2026-12-29'), '2027-01-04')
  assert.equal(nextDay('workday', '2026-12-25', '2026-12-25'), '2026-12-28')
  assert.equal(nextDay('month', '2026-01-31', '2026-01-31'), '2026-02-28')
  assert.equal(nextDay('month', '2026-01-31', '2026-02-28'), '2026-03-31')
  assert.equal(nextDay('year', '2024-02-29', '2024-02-29'), '2025-02-28')
  assert.equal(nextDay('week', '2027-01-04', '2026-12-21'), '2027-01-04') // de reeks begint pas later
})

test('afvinken zet de volgende keer klaar, terugdraaien haalt hem weg', () => {
  const task = make({ date: '2026-12-21', repeat: 'week', steps: [{ title: 'Karton', done: true }, { title: ' ' }] })
  assert.equal(stepsDone(task), '1 van 1')
  const { save } = toggleTask(task, [task], '2026-12-23')
  assert.deepEqual(save.map(t => [t.id, t.date, t.done]), [['a', '2026-12-21', '2026-12-23'], ['a@2026-12-28', '2026-12-28', '']])
  assert.equal(save[1].steps[0].done, false)

  const undone = toggleTask(save[0], save, '2026-12-24')
  assert.equal(undone.save[0].done, '')
  assert.deepEqual(undone.remove.map(t => t.id), ['a@2026-12-28'])
  // Was de volgende keer al klaar, dan blijft die staan en komt er geen tweede bij.
  const both = [save[0], { ...save[1], done: '2026-12-24' }]
  assert.deepEqual(toggleTask(both[0], both, '2026-12-24').remove, [])
  assert.equal(toggleTask(task, both, '2026-12-23').save.length, 1)
  assert.equal(nextTask(save[1], '2026-12-28').id, 'a@2027-01-04')
})

test('één keer doorschuiven houdt de vaste dag, lang te laat slaat gemiste keren over', () => {
  const moved = make({ date: '2026-12-22', since: '2026-12-21', repeat: 'week' })
  assert.equal(nextTask(moved, '2026-12-22').date, '2026-12-28')
  assert.equal(nextTask(make({ date: '2026-12-01', repeat: 'day' }), '2026-12-21').date, '2026-12-22')
})

test('oude taken blijven zoals ze waren, en zonder datum kan er niets herhalen', () => {
  assert.deepEqual(Object.keys(make({})), ['id', 'title', 'note', 'date', 'done', 'important'])
  assert.equal(make({ repeat: 'week' }).repeat, undefined)
  assert.equal(make({ date: '2026-12-21', repeat: 'constructor' }).repeat, undefined)
  assert.equal(make({ date: '2026-12-21', since: '2027-01-01', repeat: 'day' }).since, '2026-12-21')
  assert.equal(nextTask(make({ date: '2026-12-21' }), '2026-12-21'), null)
})

test('een taak die je een dag vroeger doet, komt pas de volgende week terug', () => {
  const { nextTask } = require('../src/shared/tasks')
  const { cleanTask } = require('../src/core/events')
  const task = cleanTask({ title: 'Vuilnis', date: '2026-12-27', since: '2026-12-28', repeat: 'week' })
  assert.equal(nextTask({ id: 'v', ...task }, '2026-12-27').date, '2027-01-04')
})
