const test = require('node:test')
const assert = require('node:assert/strict')
const { makePlan, replan } = require('../src/shared/studyplan')

const ALL = [0, 1, 2, 3, 4, 5, 6]
const base = { title: 'Biologie', from: '2026-12-21', examDay: '2027-01-15', weekdays: ALL, minutes: 50 }
const parts = n => Array.from({ length: n }, (_, i) => `H${i + 1}`)

test('elk onderdeel wordt geleerd en daarna gespreid herhaald, alles voor het examen', () => {
  const { blocks, most } = makePlan({ ...base, parts: parts(8) })
  for (const part of parts(8)) {
    const own = blocks.filter(b => b.title.startsWith(`${part}:`))
    assert.deepEqual(own.map(b => b.kind), ['learn', 'review', 'review'], part)
    assert.ok(own[0].date < own[1].date && own[1].date < own[2].date, part)
  }
  assert.ok(blocks.every(b => b.date >= base.from && b.date < base.examDay))
  assert.deepEqual(blocks.at(-1), { date: '2027-01-14', kind: 'test', title: 'Proefexamen Biologie', minutes: 50 })
  assert.ok(most <= 3, `te druk: ${most}`)
})

test('alleen op gekozen dagen, en ook als er weinig tijd is', () => {
  const week = makePlan({ ...base, parts: parts(4), weekdays: [0, 2, 4] })
  assert.ok(week.blocks.every(b => [1, 3, 5].includes(new Date(`${b.date}T12:00`).getDay())))
  const tomorrow = makePlan({ ...base, examDay: '2026-12-22', parts: parts(3) })
  assert.deepEqual(tomorrow.blocks.map(b => b.kind), ['learn', 'learn', 'learn'])
  assert.deepEqual(makePlan({ ...base, examDay: '2026-12-21', parts: parts(3) }).blocks, [])
  assert.equal(makePlan({ ...base, examDay: '2026-12-23', parts: parts(2) }).blocks.filter(b => b.kind === 'learn').length, 2)
})

test('grote plannen blijven snel en zo gelijk mogelijk verdeeld', () => {
  const { blocks, most, days } = makePlan({ ...base, parts: parts(30) })
  assert.equal(blocks.filter(b => b.kind === 'learn').length, 30)
  assert.ok(most <= Math.ceil(blocks.length / days) + 2, `${most} op één dag, gemiddeld ${blocks.length / days}`)
})

test('opnieuw verdelen schuift open blokken naar de dagen die er nog zijn', () => {
  const tasks = [
    { id: 'a', date: '2026-12-01', done: '' }, { id: 'b', date: '2026-12-02', done: '2026-12-02' },
    { id: 'c', date: '2026-12-10', done: '' }, { id: 'd', date: '2026-12-05', done: '' }
  ]
  const moved = replan(tasks, { today: '2026-12-21', examDay: '2026-12-27', weekdays: ALL })
  assert.deepEqual(moved.map(t => [t.id, t.date]), [['a', '2026-12-21'], ['d', '2026-12-23'], ['c', '2026-12-25']])
  assert.deepEqual(replan(tasks, { today: '2026-12-27', examDay: '2026-12-27', weekdays: ALL }), [])
})
