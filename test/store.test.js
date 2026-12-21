const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { Store } = require('../src/main/store')
const { cleanEvent } = require('../src/main/events')

test('gegevens blijven bewaard en een beschadigd bestand wordt apart gezet', t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-test-'))
  t.after(() => fs.rmSync(folder, { recursive: true }))
  new Store(folder).update({ events: [{ id: '1' }] })
  assert.equal(new Store(folder).data.events.length, 1)

  fs.writeFileSync(path.join(folder, 'dashboard.json'), '{kapot')
  assert.equal(new Store(folder).data.events.length, 0)
  assert.ok(fs.readdirSync(folder).some(f => f.includes('beschadigd')))
})

test('de oude Nederlandse beginlijst wordt vervangen, een eigen lijst niet', t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-test-'))
  t.after(() => fs.rmSync(folder, { recursive: true }))
  const feedsAfter = ids => {
    new Store(folder).update({ feeds: ids.map(id => ({ id })) })
    return new Store(folder).data.feeds.map(f => f.id)
  }
  assert.deepEqual(feedsAfter(['nos', 'nu']), ['vrt', 'hln', 'demorgen'])
  assert.deepEqual(feedsAfter(['nos']), ['nos'])
  assert.deepEqual(feedsAfter([]), [])
})

test('afspraken worden gecontroleerd', () => {
  const ok = { title: ' Tandarts ', date: '2026-12-21', start: '09:00', end: '09:30' }
  assert.equal(cleanEvent(ok).title, 'Tandarts')
  assert.throws(() => cleanEvent({ ...ok, title: ' ' }), /naam/)
  assert.throws(() => cleanEvent({ ...ok, end: '08:00' }), /eindtijd/)
  assert.equal(cleanEvent({ ...ok, start: '' }).end, '')
})
