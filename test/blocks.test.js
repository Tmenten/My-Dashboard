const test = require('node:test')
const assert = require('node:assert/strict')
const { blockId, shownBlocks, syncBlocks, withoutBlock } = require('../src/shared/blocks')
const { createService } = require('../src/core/service')
const { addDays, dayKey, fromKey } = require('../src/shared/dates')

const DAY = '2026-12-21'
const task = { id: 't', title: 'Lezen', date: DAY, done: '' }
const block = { id: blockId(task), task: 't', title: 'Lezen', date: DAY, start: '14:00', end: '15:00' }
const at = time => +fromKey(DAY, time)
const off = (tasks, now = at('10:00')) => syncBlocks([block], tasks, ['t'], now)[0]?.off

test('een blok volgt zijn taak', () => {
  assert.equal(off([task]), undefined)
  assert.equal(off([{ ...task, date: '2026-12-22' }]), true)
  assert.equal(off([{ ...task, done: DAY }]), true)
  assert.equal(off([]), true)
  assert.equal(off([{ ...task, done: DAY }], at('14:30')), undefined) // je was al bezig
  assert.equal(off([{ ...task, date: '2026-12-22' }], at('16:00')), undefined) // al voorbij
  assert.equal(syncBlocks([block], [{ ...task, title: 'Schrijven' }], ['t'], at('10:00'))[0].title, 'Schrijven')
  assert.equal(syncBlocks([{ ...block, off: true }], [task], ['t'], at('10:00'))[0].off, undefined)
  assert.deepEqual(syncBlocks([{ ...block, off: true }], [task], ['t'], at('16:00')), [])
  assert.deepEqual(shownBlocks([block, { ...block, off: true }], [{ ...task, done: DAY }]).map(e => e.done), [true])
  assert.deepEqual(withoutBlock([task, { ...task, id: 'x' }], [{ form: block }]).map(t => t.id), ['x'])
})

test('op de server blijven blok en taak gelijk, ook als je iets terugdraait', async () => {
  const data = { events: [], tasks: [], calendars: [], exams: [], subjects: [], sessions: [], cards: [], feeds: [], prefs: {}, mail: null, push: { devices: [] } }
  const service = createService({ store: { data, update: changes => Object.assign(data, changes) }, fetchImpl: () => {}, secrets: {} })
  const day = addDays(dayKey(new Date()), 1)
  const shown = async () => (await service.agenda({ fromDay: day, toDay: addDays(day, 3) })).events.map(e => [e.title, e.form.date])
  const own = { ...task, date: day }
  service.saveTasks([own])
  service.saveEvent({ ...block, date: day })
  service.saveTasks([{ ...own, done: day }])
  assert.deepEqual(await shown(), [])
  service.saveTasks([own])
  assert.deepEqual(await shown(), [['Lezen', day]])
  service.deleteTasks(['t'])
  assert.deepEqual(await shown(), [])
  service.saveTasks([own])
  service.saveEvent({ ...block, title: 'Herlezen', date: addDays(day, 1) })
  assert.deepEqual([data.tasks[0].title, data.tasks[0].date], ['Herlezen', addDays(day, 1)])
  assert.deepEqual(await shown(), [['Herlezen', addDays(day, 1)]])
})

test('een oud blok wijzigen verzet de taak niet, en een vervangen blok komt terug', async () => {
  const data = { events: [], tasks: [], calendars: [], exams: [], subjects: [], sessions: [], cards: [], feeds: [], prefs: {}, mail: null, push: { devices: [] } }
  const service = createService({ store: { data, update: changes => Object.assign(data, changes) }, fetchImpl: () => {}, secrets: {} })
  service.saveEvent(block)
  service.saveTasks([{ ...task, date: '2099-01-01' }])
  assert.equal(service.saveEvent({ ...block, note: 'x' }).before.note, '')
  assert.equal(data.tasks[0].date, '2099-01-01')
})
