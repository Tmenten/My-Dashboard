// Een kleine mailserver voor de tests. `log` houdt bij wat er gevraagd werd, `wait` bootst een trage lijn na.
const net = require('node:net')

const text = value => (value === undefined ? 'NIL' : `"${value}"`)
const literal = data => `{${Buffer.byteLength(data)}}\r\n${data}`

// Een bericht: { uid, subject, seen, flagged, header, labels, promo, parts: [{ type, id, name, body (base64) }] }, elk stuk in base64.
function structure({ parts }) {
  const one = p => {
    const [type, sub] = p.type.split('/')
    const lines = type === 'text' ? ` ${p.body.split('\n').length}` : ''
    const file = p.name ? ` NIL ("attachment" ("filename" "${p.name}"))` : ' NIL NIL'
    return `("${type}" "${sub}" ("charset" "utf-8") ${p.id ? `"<${p.id}>"` : 'NIL'} NIL "base64" ${p.size || p.body.length}${lines}${file})`
  }
  return parts.length === 1 ? one(parts[0]) : `(${parts.map(one).join('')} "${parts.some(p => p.id) ? 'related' : 'mixed'}" ("boundary" "xx") NIL NIL)`
}

function source({ subject, uid, parts }) {
  const head = `From: Noor <noor@x.be>\r\nSubject: ${subject}\r\nMessage-ID: <${uid}@x.be>\r\nMIME-Version: 1.0\r\n`
  const one = p => `Content-Type: ${p.type}; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n${p.id ? `Content-ID: <${p.id}>\r\n` : ''}${p.name ? `Content-Disposition: attachment; filename="${p.name}"\r\n` : ''}\r\n${p.body}\r\n`
  return parts.length === 1 ? head + one(parts[0]) : `${head}Content-Type: multipart/mixed; boundary=xx\r\n\r\n${parts.map(p => `--xx\r\n${one(p)}`).join('')}--xx--\r\n`
}

async function imapServer(t, messages, { wait = 0, gmail = false } = {}) {
  const log = []
  const sockets = new Set()
  const server = net.createServer(socket => {
    sockets.add(socket)
    log.push('verbinding')
    let buffer = ''
    let idle = ''
    const send = out => setTimeout(() => socket.destroyed || socket.write(out), wait)
    socket.on('error', () => {})
    socket.on('close', () => sockets.delete(socket))
    send('* OK klaar\r\n')

    const fetch = (args, byUid) => {
      const [set, ...rest] = args.split(' ')
      const items = rest.join(' ')
      const last = byUid ? Math.max(0, ...messages.map(m => m.uid)) : messages.length
      const ranges = set.split(',').map(r => r.split(':').map(n => (n === '*' ? last : Number(n))))
      let out = ''
      messages.forEach((m, i) => {
        const n = byUid ? m.uid : i + 1
        if (!ranges.some(([a, b = a]) => n >= Math.min(a, b) && n <= Math.max(a, b))) return
        const got = [`UID ${m.uid}`]
        if (/FLAGS/.test(items)) got.push(`FLAGS (${[m.seen && '\\Seen', m.flagged && '\\Flagged'].filter(Boolean).join(' ')})`)
        if (/INTERNALDATE/.test(items)) got.push('INTERNALDATE "22-Dec-2026 09:00:00 +0100"')
        if (/RFC822\.SIZE/.test(items)) got.push(`RFC822.SIZE ${m.parts.reduce((sum, p) => sum + (p.size || p.body.length), 300)}`)
        if (/ENVELOPE/.test(items)) got.push(`ENVELOPE ("Tue, 22 Dec 2026 09:00:00 +0100" ${text(m.subject)} (("Noor" NIL "noor" "x.be")) NIL NIL (("Ik" NIL "ik" "x.be")) NIL NIL NIL "<${m.uid}@x.be>")`)
        if (/BODYSTRUCTURE/.test(items)) got.push(`BODYSTRUCTURE ${structure(m)}`)
        if (/X-GM-LABELS/.test(items)) got.push(`X-GM-LABELS (${(m.labels || []).map(l => `"${l.replace(/\\/g, '\\\\')}"`).join(' ')})`)
        for (const [, name, , from, count] of items.matchAll(/BODY\.PEEK\[([^\]]*)\](<(\d+)\.(\d+)>)?/gi)) {
          const part = /^\d+$/.test(name) && m.parts[name - 1]
          let data = name === '' ? source(m) : /^HEADER\.FIELDS/i.test(name) ? `${m.header || ''}\r\n` : part ? part.body : /MIME$/i.test(name) ? `Content-Type: ${m.parts[parseInt(name) - 1].type}; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n` : ''
          if (count) data = data.slice(+from, +from + +count)
          got.push(`BODY[${name.toUpperCase()}]${count ? `<${from}>` : ''} ${literal(data)}`)
        }
        out += `* ${i + 1} FETCH (${got.join(' ')})\r\n`
      })
      return out
    }

    socket.on('data', chunk => {
      buffer += chunk
      for (let end; (end = buffer.indexOf('\r\n')) >= 0; ) {
        const line = buffer.slice(0, end)
        buffer = buffer.slice(end + 2)
        if (idle) {
          if (/^DONE/i.test(line)) send(`${idle} OK klaar\r\n`)
          idle = ''
          continue
        }
        const [, tag, uid, name, args = ''] = line.match(/^(\S+) (UID )?(\S+) ?(.*)$/i) || []
        if (!tag) continue
        const command = name.toUpperCase()
        log.push(`${uid ? 'UID ' : ''}${command}${/LOGIN|AUTH/.test(command) ? '' : ` ${args}`}`.trim())
        if (command === 'IDLE') {
          idle = tag
          send('+ wacht\r\n')
          continue
        }
        if (command === 'LOGOUT') {
          send(`* BYE dag\r\n${tag} OK dag\r\n`)
          setTimeout(() => socket.end(), wait)
          continue
        }
        let out = ''
        if (command === 'CAPABILITY') out = '* CAPABILITY IMAP4rev1 IDLE UIDPLUS\r\n'.replace('\r\n', gmail ? ' X-GM-EXT-1\r\n' : '\r\n')
        if (/^(SELECT|EXAMINE)$/.test(command)) out = `* ${messages.length} EXISTS\r\n* FLAGS (\\Seen)\r\n* OK [UIDVALIDITY 1] ok\r\n* OK [UIDNEXT 999] ok\r\n`
        if (command === 'NOOP') out = `* ${messages.length} EXISTS\r\n`
        if (command === 'SEARCH') out = `* SEARCH ${messages.filter(m => (/X-GM-RAW/.test(args) ? m.promo : !m.seen)).map(m => m.uid).join(' ')}\r\n`
        if (command === 'FETCH') out = fetch(args, uid)
        if (command === 'STORE') {
          for (const m of messages) if (args.split(' ')[0].split(',').includes(String(m.uid))) m.seen = args.includes('+FLAGS')
        }
        send(`${out}${tag} OK ${/SELECT/.test(command) ? '[READ-WRITE] ' : command === 'EXAMINE' ? '[READ-ONLY] ' : ''}klaar\r\n`)
      }
    })
  })
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  const drop = () => sockets.forEach(s => s.destroy())
  t.after(() => {
    drop()
    server.close()
  })
  return { log, drop, account: { host: '127.0.0.1', port: server.address().port, secure: false, user: 'ik@x.be', password: 'p' } }
}

module.exports = { imapServer }
