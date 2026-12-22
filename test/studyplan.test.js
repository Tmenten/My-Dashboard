const test = require('node:test')
const assert = require('node:assert/strict')
const { makePlan, replan, replanAll, roomOn, studyLate, extraReview, examEvents } = require('../src/shared/studyplan')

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

test('het plan houdt rekening met wat er al op je dagen staat', () => {
  const room = day => (day <= '2026-12-25' ? 0 : 2) // de eerste dagen zijn vol
  const { blocks, most, short } = makePlan({ ...base, parts: parts(8), room })
  assert.ok(blocks.every(b => b.date > '2026-12-25'))
  assert.ok(most <= 2)
  assert.equal(short, 0)
  assert.equal(blocks.length, 25)
})

test('past niet alles, dan valt herhaling weg en nooit nieuwe leerstof', () => {
  const { blocks, short } = makePlan({ ...base, examDay: '2026-12-31', parts: parts(8), room: () => 1 })
  assert.equal(blocks.filter(b => b.kind === 'learn').length, 8)
  assert.ok(short > 0)
  assert.ok(makePlan({ ...base, examDay: '2026-12-31', parts: parts(8), room: () => 0 }).blocks.filter(b => b.kind === 'learn').length === 8)
})

test('ruimte op een dag: afspraken, andere examens en andere blokken tellen mee', () => {
  const at = (day, h) => new Date(`${day}T${String(h).padStart(2, '0')}:00`).getTime()
  const events = [{ title: 'Les', start: at('2026-12-22', 8), end: at('2026-12-22', 20) }]
  const tasks = [{ id: 'x', exam: 'b', date: '2026-12-23', minutes: 50, done: '' }, { id: 'y', exam: 'a', date: '2026-12-23', minutes: 50, done: '' }]
  const room = roomOn({ events, tasks, exams: [{ id: 'b', date: '2026-12-24' }], exam: 'a', now: at('2026-12-21', 7), minutes: 50, dayStart: 8, dayEnd: 22 })
  assert.deepEqual(['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'].map(room), [4, 1, 3, 1])
})

test('alle examens samen opnieuw verdelen geeft nooit te volle dagen', () => {
  const exams = [{ id: 'a', title: 'A', date: '2026-12-28', weekdays: ALL }, { id: 'b', title: 'B', date: '2027-01-08', weekdays: ALL }]
  const tasks = exams.flatMap(({ id }) => Array.from({ length: 12 }, (_, i) => ({ id: `${id}${i}`, exam: id, title: `H${i % 4}: ${i}`, minutes: 50, done: '', date: `2026-12-${String(5 + i).padStart(2, '0')}` })))
  const now = new Date('2026-12-21T07:00').getTime()
  const moved = replanAll(tasks, exams, { today: '2026-12-21', events: [], now, prefs: { focusMinutes: 25, dayStart: 8, dayEnd: 22 } })
  assert.equal(moved.length, 24)
  const perDay = {}
  for (const t of moved) perDay[t.date] = (perDay[t.date] || 0) + 1
  assert.ok(Math.max(...Object.values(perDay)) <= 4, JSON.stringify(perDay))
  assert.ok(moved.every(t => t.date < exams.find(e => e.id === t.exam).date))
  for (const id of ['a', 'b']) {
    const own = moved.filter(t => t.exam === id && t.title.startsWith('H0:')).map(t => t.date)
    assert.equal(new Set(own).size, own.length)
  }
  assert.equal(studyLate(tasks, exams, '2026-12-21').late.length, 24)
  assert.equal(studyLate(tasks, exams, '2026-12-30').over.length, 12)
})

test('een examen staat als afspraak in de agenda', () => {
  const [a, b, c] = examEvents([{ id: '1', title: 'Recht', date: '2027-01-13', start: '13:30', location: 'Aula' }, { id: '2', title: 'Paper', date: '2027-01-14' }, { id: '3', title: 'Laat', date: '2027-01-14', start: '22:30' }], [])
  assert.deepEqual([a.start, a.end, a.location, a.exam], ['13:30', '15:30', 'Aula', '1'])
  assert.deepEqual([b.start, b.end], ['', ''])
  assert.equal(c.end, '23:59')
})

test('wat moeilijk ging, komt terug voor het examen', () => {
  const task = { id: 'x', title: 'H1: leren', minutes: 50, subject: 's' }
  assert.equal(extraReview(task, { id: 'e', date: '2026-12-30' }, '2026-12-21').date, '2026-12-23')
  assert.equal(extraReview(task, { id: 'e', date: '2026-12-23' }, '2026-12-21').date, '2026-12-22')
  assert.equal(extraReview(task, { id: 'e', date: '2026-12-22' }, '2026-12-21'), null)
  assert.equal(extraReview(task, { id: 'e', date: '2026-12-30' }, '2026-12-21').title, 'H1: extra herhalen')
})
