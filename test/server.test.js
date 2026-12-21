const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { Store } = require('../src/core/store')
const { createService } = require('../src/core/service')
const { createServer } = require('../src/server/app')
const { fileSecrets } = require('../src/server/secrets')

const tempFolder = t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-test-'))
  t.after(() => fs.rmSync(folder, { recursive: true }))
  return folder
}
const makeService = folder =>
  createService({ store: new Store(folder), fetchImpl: fetch, secrets: fileSecrets(folder) })

test('alleen de eigenaar komt binnen, ook niet zonder Tailscale-vermelding', async t => {
  const folder = tempFolder(t)
  fs.writeFileSync(path.join(folder, 'index.html'), 'dashboard')
  const server = createServer({ service: makeService(folder), publicDir: folder, owner: 'Thijs@voorbeeld.be' })
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  t.after(() => server.close())
  const base = `http://127.0.0.1:${server.address().port}`
  const me = { 'Tailscale-User-Login': 'thijs@voorbeeld.be' }
  const status = async (url, options) => (await fetch(base + url, options)).status

  assert.equal(await status('/'), 403)
  assert.equal(await status('/', { headers: { 'Tailscale-User-Login': 'ander@voorbeeld.be' } }), 403)
  assert.equal(await status('/', { headers: me }), 200)
  assert.equal(await status('/dashboard.json', { headers: me }), 404)
  assert.equal(await status('/health'), 200)

  const post = headers => ({ method: 'POST', headers, body: '' })
  assert.equal(await status('/api/settings', post({ 'X-Dashboard': '1' })), 403)
  assert.equal(await status('/api/settings', post(me)), 403) // andere website namens jou
  const reply = await (await fetch(`${base}/api/settings`, post({ ...me, 'X-Dashboard': '1' }))).json()
  assert.equal(reply.data.mail, null)
  const unknown = await (await fetch(`${base}/api/constructor`, post({ ...me, 'X-Dashboard': '1' }))).json()
  assert.equal(unknown.ok, false)
})

test('zonder ingestelde eigenaar komt niemand binnen', async t => {
  const server = createServer({ service: {}, publicDir: tempFolder(t) })
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  t.after(() => server.close())
  assert.equal((await fetch(`http://127.0.0.1:${server.address().port}/`)).status, 403)
})

test('een wachtwoord wordt versleuteld en is na herstart leesbaar', t => {
  const folder = tempFolder(t)
  const secret = fileSecrets(folder).encrypt('geheim')
  assert.ok(!Buffer.from(secret, 'base64').includes('geheim'))
  assert.equal(fileSecrets(folder).decrypt(secret), 'geheim')
  assert.throws(() => fileSecrets(tempFolder(t)).decrypt(secret))
})

test('een back-up verhuist afspraken en bronnen, zonder wachtwoord en zonder dubbelen', t => {
  const from = tempFolder(t)
  new Store(from).update({
    events: [{ id: 'a', title: 'Tandarts', date: '2026-12-22', start: '09:00', end: '', location: '' }],
    calendars: [{ id: 'k', name: 'Werk', url: 'https://voorbeeld.be/x.ics' }],
    feeds: [{ id: 'f', name: 'Krant', url: 'https://voorbeeld.be/rss' }],
    mail: { user: 'x', secret: 'geheim' }
  })
  const backup = JSON.parse(JSON.stringify(makeService(from).exportData()))
  assert.equal(backup.mail, undefined)

  const to = tempFolder(t)
  const service = makeService(to)
  service.importData(backup)
  service.importData(backup)
  const { events, calendars, feeds } = new Store(to).data
  assert.deepEqual([events.length, calendars.length, feeds.length], [1, 1, 1])
  assert.equal(events[0].title, 'Tandarts')
  assert.throws(() => service.importData({ foo: 1 }), /geen back-up/)
  assert.throws(() => service.importData({ ...backup, feeds: [{ url: 'file:///etc/passwd' }] }), /https/)
})
