const test = require('node:test')
const assert = require('node:assert/strict')
const { addresses, forwardSubject, forwarded, quote, replySubject, speaksOfFile } = require('../src/shared/reply')
const { attachmentsOf, pickFolder } = require('../src/core/mail')
const { sendMail, smtpServers } = require('../src/core/send-mail')

test('adressen, onderwerp en het bericht eronder', () => {
  assert.deepEqual(addresses('Noor <noor@x.be>; jan@x.be, jan@x.be,'), { list: ['noor@x.be', 'jan@x.be'], wrong: [] })
  assert.deepEqual(addresses('noor, a@b, c@d.be').wrong, ['noor', 'a@b'])
  assert.equal(replySubject('Etentje'), 'Re: Etentje')
  assert.equal(replySubject('RE: Etentje'), 'RE: Etentje')
  assert.equal(quote({ from: 'Noor', date: 'maandag', text: 'Hoi\n\nTot dan' }), '\n\nOp maandag schreef Noor:\n> Hoi\n>\n> Tot dan')
  assert.equal(quote({ from: 'Noor', date: 'maandag', text: '' }), '')
})

test('doorsturen, en een vergeten bijlage', () => {
  assert.equal(forwardSubject('Verslag'), 'Fwd: Verslag')
  assert.equal(forwardSubject('FW: Verslag'), 'FW: Verslag')
  assert.equal(
    forwarded({ from: 'Noor', address: 'noor@x.be', date: 'maandag', subject: 'Verslag', text: 'Hoi' }),
    '\n\nDoorgestuurd bericht\nVan: Noor <noor@x.be>\nDatum: maandag\nOnderwerp: Verslag\n\nHoi'
  )
  for (const text of ['Zie de bijlage.', 'in bijlage vind je', 'see attached']) assert.ok(speaksOfFile(text), text)
  assert.ok(!speaksOfFile('Bijna klaar'))
})

test('de bijlagen van een mail, zonder wat in de tekst zelf staat', () => {
  const file = (part, type, more) => ({ part, type, size: 1000, encoding: 'base64', ...more })
  const mail = {
    type: 'multipart/mixed',
    childNodes: [
      {
        type: 'multipart/related',
        childNodes: [
          { type: 'multipart/alternative', childNodes: [file('1.1.1', 'text/plain'), file('1.1.2', 'text/html')] },
          file('1.2', 'image/png', { id: '<logo>', disposition: 'inline', dispositionParameters: { filename: 'logo.png' } })
        ]
      },
      file('2', 'application/pdf', { disposition: 'attachment', dispositionParameters: { filename: '../Verslag\u202e.pdf' } }),
      file('3', 'text/plain', { encoding: '7bit', disposition: 'attachment' }),
      file('4', 'message/rfc822', { envelope: { subject: 'Oude mail' }, childNodes: [file('4', 'application/zip')] })
    ]
  }
  assert.deepEqual(attachmentsOf(mail).map(a => [a.part, a.name, a.size]), [['2', '..-Verslag.pdf', 730], ['3', 'Bijlage', 1000], ['4', 'Oude mail.eml', 730]])
  assert.deepEqual(attachmentsOf({ type: 'text/plain' }), [])
  assert.deepEqual(attachmentsOf({ type: 'application/pdf', parameters: { name: 'scan.pdf' }, size: 5 }), [{ part: '1', type: 'application/pdf', size: 5, name: 'scan.pdf' }])
})

test('de juiste map, hoe je maildienst die ook noemt', () => {
  const gmail = [{ path: 'INBOX', name: 'INBOX' }, { path: '[Gmail]/Alle e-mail', name: 'Alle e-mail', specialUse: '\\All' }, { path: '[Gmail]/Prullenbak', name: 'Prullenbak', specialUse: '\\Trash' }]
  assert.equal(pickFolder(gmail, 'archive'), '[Gmail]/Alle e-mail')
  assert.equal(pickFolder(gmail, 'trash'), '[Gmail]/Prullenbak')
  const plain = [{ path: 'INBOX.Archief', name: 'Archief' }, { path: 'INBOX.Verwijderde items', name: 'Verwijderde items' }]
  assert.equal(pickFolder(plain, 'archive'), 'INBOX.Archief')
  assert.equal(pickFolder(plain, 'trash'), 'INBOX.Verwijderde items')
  assert.equal(pickFolder(plain, 'sent'), undefined)
})

test('versturen gaat nooit over een open lijn of zonder geldig adres', async () => {
  assert.deepEqual(smtpServers({ host: 'imap.gmail.com' }), [{ host: 'smtp.gmail.com', port: 465 }])
  assert.deepEqual(smtpServers({ host: 'imap.telenet.be' }).map(s => `${s.host}:${s.port}`), ['smtp.telenet.be:465', 'smtp.telenet.be:587'])
  const account = { host: 'imap.x.be', user: 'ik@x.be', password: 'p', smtp: { host: '127.0.0.1', port: 9 } }
  await assert.rejects(sendMail(account, { to: 'noor', text: 'x' }), /geen e-mailadres/)
  await assert.rejects(sendMail(account, { to: 'a@b.be', text: ' ' }), /nog leeg/)
  await assert.rejects(sendMail(account, { text: 'x' }), /naar wie/)
  await assert.rejects(sendMail(account, { to: 'a@b.be', text: 'x' }), /niet verstuurd/)
})
