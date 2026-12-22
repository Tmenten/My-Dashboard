const test = require('node:test')
const assert = require('node:assert/strict')
const net = require('node:net')
const { simpleParser } = require('mailparser')
const { sendMail } = require('../src/core/send-mail')

// Een kleine mailserver: `refuse` weigert een adres, `drop` verbreekt de lijn na het bericht.
async function smtp(t, { refuse, drop } = {}) {
  const got = []
  const server = net.createServer(socket => {
    let data = false
    let text = ''
    socket.on('error', () => {})
    socket.write('220 test\r\n')
    socket.on('data', chunk => {
      text += chunk
      if (data) {
        if (!text.endsWith('\r\n.\r\n')) return
        got.push(text)
        ;[data, text] = [false, '']
        return drop ? socket.destroy() : socket.write('250 ok\r\n')
      }
      for (const line of text.split('\r\n').slice(0, -1)) {
        if (/^EHLO/i.test(line)) socket.write('250-test\r\n250 AUTH PLAIN\r\n')
        else if (/^AUTH/i.test(line)) socket.write('235 ok\r\n')
        else if (/^RCPT/i.test(line)) socket.write(refuse && line.includes(refuse) ? '550 onbekend\r\n' : '250 ok\r\n')
        else if (/^DATA/i.test(line)) {
          data = true
          socket.write('354 ga verder\r\n')
        } else if (/^QUIT/i.test(line)) socket.end('221 dag\r\n')
        else socket.write('250 ok\r\n')
      }
      text = ''
    })
  })
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  t.after(() => server.close())
  return { got, account: { host: 'imap.x.be', user: 'ik@x.be', password: 'p', smtp: { host: '127.0.0.1', port: server.address().port, plain: true } } }
}

test('je hoort het als één adres de mail niet kreeg', async t => {
  const { account, got } = await smtp(t, { refuse: 'fout@y.be' })
  const { rejected } = await sendMail(account, { to: 'goed@y.be, fout@y.be', text: 'Hoi' })
  assert.deepEqual(rejected, ['fout@y.be'])
  assert.equal(got.length, 1)
})

test('valt de lijn weg tijdens het versturen, dan zeggen we niet dat het mislukte', async t => {
  const { account, got } = await smtp(t, { drop: true })
  await assert.rejects(sendMail(account, { to: 'goed@y.be', text: 'Hoi' }), /Kijk eerst bij je verzonden mail/)
  assert.equal(got.length, 1)
})

test('bijlagen gaan mee, zonder ooit een bestand van de server zelf te lezen', async t => {
  const { account, got } = await smtp(t)
  const data = Buffer.from('één verslag').toString('base64')
  await sendMail(account, { to: 'goed@y.be', files: [{ name: 'Verslag één.txt', type: 'text/plain', data, path: '/etc/hostname', href: 'http://x.be' }] })
  const { attachments } = await simpleParser(got[0])
  assert.deepEqual(attachments.map(a => [a.filename, a.contentType, a.content.toString()]), [['Verslag één.txt', 'text/plain', 'één verslag']])
  const big = { name: 'groot', data: Buffer.alloc(7 * 1024 * 1024).toString('base64') }
  await assert.rejects(sendMail(account, { to: 'goed@y.be', text: 'Hoi', files: [big, big] }), /te groot/)
  assert.equal(got.length, 1)
})
