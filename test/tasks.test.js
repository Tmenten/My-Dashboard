const test = require('node:test')
const assert = require('node:assert/strict')
const { tasksOnDay, groupTasks } = require('../src/shared/tasks')

const task = (title, date, done = '', important = false) => ({ title, date, done, important })
const all = [
  task('oud', '2026-12-18'),
  task('nu', '2026-12-21'),
  task('dringend', '2026-12-21', '', true),
  task('straks', '2026-12-23'),
  task('ooit', ''),
  task('klaar', '2026-12-18', '2026-12-21')
]
const names = list => list.map(t => t.title)

test('open taken schuiven mee naar vandaag, afgeronde blijven op hun dag', () => {
  assert.deepEqual(names(tasksOnDay(all, '2026-12-21', '2026-12-21')), ['dringend', 'oud', 'nu', 'klaar'])
  assert.deepEqual(names(tasksOnDay(all, '2026-12-23', '2026-12-21')), ['straks'])
  assert.deepEqual(names(tasksOnDay(all, '2026-12-18', '2026-12-21')), ['oud'])
})

test('taken staan in de juiste groep', () => {
  const groups = groupTasks(all, '2026-12-21')
  assert.deepEqual(Object.values(groups).map(names), [['dringend', 'oud', 'nu'], ['straks'], ['ooit'], ['klaar']])
})
