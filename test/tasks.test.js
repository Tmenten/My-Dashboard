const test = require('node:test')
const assert = require('node:assert/strict')
const { tasksOnDay, groupTasks, withChanges, mergeChanges } = require('../src/shared/tasks')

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

test('een wijziging op het ene toestel laat die van het andere staan', () => {
  const old = { id: 'a', title: 'Brief', note: '', date: '2026-12-21', done: '', important: false }
  const elsewhere = { ...old, note: 'postzegel kopen', done: '2026-12-21' }
  const [sent] = withChanges([{ ...old, date: '2026-12-22', repeat: '', steps: [] }], [old])
  assert.deepEqual(sent.changed, ['date'])
  assert.deepEqual(mergeChanges(sent, elsewhere), { ...elsewhere, date: '2026-12-22' })
  assert.deepEqual(mergeChanges(sent, undefined).title, 'Brief') // elders verwijderd: dan komt hij heel terug
  assert.equal(withChanges([{ ...old, id: 'nieuw' }], [old])[0].changed, undefined)
})
