const test = require('node:test')
const assert = require('node:assert/strict')
const { imapServer } = require('./imap-server')
const { cleanSenders, groupMail, isNewsletter, waiting, withSender } = require('../src/shared/mail-kind')
const { forgetMail, getMail, getMessage, knownMail, loadMail, markMessage, getAttachment, moveMessage } = require('../src/core/mail')

const b64 = data => Buffer.from(data).toString('base64')
const html = (uid, body, more = {}) => ({ uid, subject: `Mail ${uid}`, seen: false, parts: [{ type: 'text/html', body: b64(body) }], ...more })
const logins = log => log.filter(l => l === 'LOGIN').length
const quiet = async log => {
  for (let n = -1; n !== log.length; ) {
    n = log.length
    await new Promise(done => setTimeout(done, 60))
  }
}

test('je lijst en je mails delen één verbinding, en vooraf opgehaalde mails gaan meteen open', async t => {
  t.after(forgetMail)
  const messages = [html(1, '<p>Een</p>', { seen: true }), html(2, '<p>Twee</p>')]
  const { log, account } = await imapServer(t, messages)
  assert.equal(knownMail(account), null)
  const { unread, messages: list } = await loadMail(account, 25)
  assert.deepEqual([unread, list.length], [1, 2])
  assert.equal(knownMail(account).unread, 1)
  assert.equal(knownMail({ ...account, user: 'ander@x.be' }), null, 'een andere mailbox krijgt je lijst niet te zien')
  await quiet(log)
  assert.equal(messages[1].seen, false, 'vooraf ophalen zet niets op gelezen')

  log.length = 0
  const mail = await getMessage(account, 2, { markRead: true })
  assert.deepEqual([mail.html, mail.read, messages[1].seen], ['<p>Twee</p>', true, true])
  assert.deepEqual(log.filter(l => /FETCH|LOGIN|verbinding/.test(l)), [])

  messages.push(html(3, '<p>Drie</p>'))
  assert.equal((await loadMail(account, 25)).messages.length, 3, 'nieuwe mail komt erbij op dezelfde verbinding')
  assert.equal(logins(log), 0)
})

test('valt de verbinding weg, dan lees je gewoon verder op een nieuwe', async t => {
  t.after(forgetMail)
  const { log, drop, account } = await imapServer(t, [html(1, '<p>Een</p>')])
  await getMail(account)
  drop()
  assert.equal((await getMail(account)).messages.length, 1)
  assert.equal(logins(log), 2)
  drop()
  await new Promise(done => setTimeout(done, 50))
  await markMessage(account, 1, true)
  assert.equal(logins(log), 3)
})

test('tegelijk vragen geeft één aanmelding, en een ander wachtwoord een nieuwe', async t => {
  t.after(forgetMail)
  const { log, account } = await imapServer(t, [html(1, '<p>Een</p>')], { wait: 5 })
  await Promise.all([getMail(account), getMail(account), getMessage(account, 1)])
  assert.equal(logins(log), 1)
  await getMail({ ...account, password: 'ander' })
  assert.equal(logins(log), 2)
})

test('een grote mail opent zonder haar bijlage op te halen, met accenten en plaatjes in de tekst', async t => {
  t.after(forgetMail)
  const file = b64(Buffer.alloc(900 * 1024, 1))
  const big = {
    uid: 1,
    subject: 'Verslag',
    parts: [
      { type: 'text/html', body: b64('<p>Één café</p><img src="cid:logo@x">') },
      { type: 'image/png', id: 'logo@x', body: b64('plaatje') },
      { type: 'application/pdf', name: 'verslag.pdf', body: file }
    ]
  }
  const { log, account } = await imapServer(t, [big])
  const mail = await getMessage(account, 1)
  assert.equal(mail.html, `<p>Één café</p><img src="data:image/png;base64,${b64('plaatje')}">`)
  assert.deepEqual(mail.attachments.map(a => a.name), ['verslag.pdf'])
  assert.ok(!log.some(l => /PEEK\[3/.test(l)), 'de bijlage bleef op de server')
  assert.equal(Buffer.from(await getAttachment(account, 1, '3'), 'base64').length, 900 * 1024)
})

test('een map die er niet is, geeft een duidelijke fout en de lijn blijft bruikbaar', async t => {
  t.after(forgetMail)
  const { account } = await imapServer(t, [html(1, '<p>Een</p>')])
  await assert.rejects(moveMessage(account, 1, 'archive'), /archief/)
  assert.equal((await getMail(account)).messages.length, 1)
})

const kinds = data => Object.fromEntries(data.messages.map(m => [m.uid, m.kind]))

test('Gmail zegt zelf wat belangrijk en wat reclame is, en een ster wint altijd', async t => {
  t.after(forgetMail)
  const { log, account } = await imapServer(
    t,
    [
      html(1, 'a', { labels: ['\\Important'] }),
      html(2, 'b', { promo: true, labels: ['\\Important'] }),
      html(3, 'c', { header: 'List-Unsubscribe: <https://x.be>\r\n' }),
      html(4, 'd', { promo: true, flagged: true }),
      html(5, 'e')
    ],
    { gmail: true }
  )
  assert.deepEqual(kinds(await getMail(account)), { 1: 'important', 2: 'bulk', 3: 'normal', 4: 'important', 5: 'normal' })
  log.length = 0
  await getMail(account)
  assert.ok(!log.some(l => /X-GM-RAW/.test(l)), 'wat Gmail al zei, vragen we niet opnieuw')
})

test('bij een andere dienst telt of het een nieuwsbrief is', async t => {
  t.after(forgetMail)
  const { account } = await imapServer(t, [html(1, 'a', { flagged: true }), html(2, 'b', { header: 'List-Unsubscribe: <https://x.be>\r\n' }), html(3, 'c', { header: 'Precedence: bulk\r\n' }), html(4, 'd')])
  assert.deepEqual(kinds(await getMail(account)), { 1: 'important', 2: 'bulk', 3: 'bulk', 4: 'normal' })
  assert.equal(isNewsletter('List-Unsubscribe:\r\n'), false)
})

test('je eigen keuze per afzender gaat voor, en niets verdwijnt', () => {
  const messages = [{ uid: 1, address: 'Noor@x.be', kind: 'bulk' }, { uid: 2, address: 'winkel@y.be', kind: 'important' }, { uid: 3, address: '' }]
  const senders = withSender(withSender({}, 'noor@X.be ', 'important'), 'winkel@y.be', 'bulk')
  const uids = groups => Object.values(groups).map(list => list.map(m => m.uid))
  assert.deepEqual(uids(groupMail(messages, senders)), [[1], [3], [2]])
  assert.deepEqual(uids(groupMail(messages, withSender(senders, 'NOOR@x.be', ''))), [[], [3], [1, 2]])
  assert.deepEqual(cleanSenders({ 'A@b.be': 'bulk', geen: 'bulk', 'c@d.be': 'raar', '__proto__@x.be': 'important' }), { 'a@b.be': 'bulk', '__proto__@x.be': 'important' })
  assert.deepEqual(cleanSenders(['a@b.be']), {})
  const data = { unread: 9, messages: [{ unread: true, kind: 'bulk' }, { unread: false, kind: 'bulk' }, { unread: true, kind: 'normal' }] }
  assert.deepEqual([waiting(data, { mailGroups: true }), waiting(data, { mailGroups: false }), waiting(undefined, {})], [8, 9, 0])
})
