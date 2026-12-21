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

test('de lokale versie antwoordt alleen op haar eigen adres', async t => {
  const http = require('node:http')
  const folder = tempFolder(t)
  fs.writeFileSync(path.join(folder, 'index.html'), 'dashboard')
  const server = createServer({ service: makeService(folder), publicDir: folder, local: true })
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  t.after(() => server.close())
  const status = host =>
    new Promise(done => http.get({ port: server.address().port, host: '127.0.0.1', headers: { Host: host } }, response => done(response.resume().statusCode)))
  assert.equal(await status('localhost:3000'), 200)
  assert.equal(await status('127.0.0.1:3000'), 200)
  assert.equal(await status('evil.example'), 403)
})

test('elk toestel bewaart alleen zijn eigen indeling van Home', t => {
  const service = makeService(tempFolder(t))
  const before = service.settings().prefs.homes
  service.savePrefs({ homes: { phone: before.phone.slice(0, 2) } })
  const { homes } = service.savePrefs({ homes: { desk: before.desk.slice(0, 1) } }).prefs
  assert.deepEqual([homes.phone.length, homes.desk.length], [2, 1])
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

test('taken en voorkeuren worden bewaard en verhuizen mee in de back-up', async t => {
  const service = makeService(tempFolder(t))
  const [task] = service.saveTasks([{ title: ' Melk ', date: '2026-12-21' }])
  assert.equal(task.title, 'Melk')
  service.saveTasks([{ ...task, done: '2026-12-21' }])
  assert.deepEqual(service.tasks().map(x => x.done), ['2026-12-21'])
  assert.throws(() => service.saveTasks([{ title: '' }]), /naam/)

  service.savePrefs({ theme: 'dark', accent: 'onzin', sections: [{ id: 'mail', on: true }, { id: 'news', on: false }] })
  const { prefs } = service.savePrefs({ name: 'Thijs' })
  assert.deepEqual([prefs.theme, prefs.accent, prefs.name], ['dark', 'blue', 'Thijs'])
  assert.deepEqual(prefs.sections.map(s => `${s.id}:${s.on}`), ['mail:true', 'news:false', 'agenda:true', 'tasks:true', 'focus:true'])

  const other = makeService(tempFolder(t))
  other.importData(JSON.parse(JSON.stringify(service.exportData())))
  assert.equal(other.tasks().length, 1)
  assert.equal(other.settings().prefs.theme, 'dark')
  service.deleteTasks([task.id])
  assert.equal(service.tasks().length, 0)

  service.saveEvent({ title: 'Les', date: '2026-12-01', start: '09:00', end: '10:00', repeat: 'week' })
  const { events } = await service.agenda({ fromDay: '2026-12-14', toDay: '2026-12-28' })
  assert.deepEqual(events.map(e => e.on), ['2026-12-15', '2026-12-22'])
})

test('vakken, examens en focustijd verhuizen mee, en Focus krijgt een plek in de balk', t => {
  const service = makeService(tempFolder(t))
  const subject = service.saveSubject({ name: 'Biologie', color: 2 })
  const exam = service.saveExam({ title: 'Examen biologie', subject: subject.id, date: '2027-01-15' })
  service.saveTasks([{ title: 'H1: leren', date: '2026-12-22', exam: exam.id, subject: subject.id, minutes: 50 }])
  service.saveSession({ start: 1766300400000, day: '2026-12-21', minutes: 25, title: 'H1', subject: subject.id })
  const backup = JSON.parse(JSON.stringify(service.exportData()))
  const other = makeService(tempFolder(t))
  other.importData(backup)
  other.importData(backup)
  const { subjects, exams, sessions } = other.exportData()
  assert.deepEqual([subjects.length, exams.length, sessions.length], [1, 1, 1])
  assert.deepEqual([other.tasks()[0].exam, other.tasks()[0].minutes], [exams[0].id, 50])
  other.importData({ type: 'mijn-dashboard' }) // een oude back-up zonder vakken wist niets
  assert.equal(other.exportData().subjects.length, 1)

  const order = sections => service.savePrefs({ sections: sections.map(id => ({ id, on: true })) }).prefs.sections.map(s => s.id).join()
  assert.equal(order(['agenda', 'tasks', 'news', 'mail']), 'agenda,tasks,focus,mail,news')
  assert.equal(order(['tasks', 'agenda', 'news', 'mail']), 'tasks,focus,agenda,news,mail')
  assert.equal(order(['news', 'focus', 'tasks', 'agenda', 'mail']), 'news,focus,tasks,agenda,mail')
})
