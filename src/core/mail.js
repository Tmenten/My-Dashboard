const { ImapFlow } = require('imapflow')
const { simpleParser } = require('mailparser')
const { UserError } = require('./errors')

const MAX_MESSAGE_BYTES = 3 * 1024 * 1024

function explain(error, host) {
  if (error instanceof UserError) return error
  if (error.authenticationFailed) {
    return new UserError(
      'Inloggen lukt niet. Controleer je e-mailadres en gebruik een app-wachtwoord, niet je gewone wachtwoord.'
    )
  }
  if (error.code === 'ENOTFOUND') return new UserError(`Mailserver ${host} is niet gevonden. Controleer de servernaam.`)
  return new UserError('Geen verbinding met je mail. Controleer je internet en probeer het opnieuw.')
}

// Opent de inbox alleen-lezen: het dashboard verandert nooit iets aan je mail.
async function withInbox(account, work) {
  const client = new ImapFlow({
    host: account.host,
    port: account.port,
    secure: account.secure !== false,
    auth: { user: account.user, pass: account.password },
    logger: false,
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 30000
  })
  client.on('error', () => {}) // de fout komt ook uit de lopende opdracht hieronder
  try {
    await client.connect()
    const lock = await client.getMailboxLock('INBOX', { readOnly: true })
    try {
      return await work(client)
    } finally {
      lock.release()
    }
  } catch (error) {
    throw explain(error, account.host)
  } finally {
    client.logout().catch(() => client.close())
  }
}

const person = address => address?.name || address?.address || 'Onbekende afzender'

function getMail(account, limit = 25) {
  return withInbox(account, async client => {
    const total = client.mailbox.exists
    const unseen = (await client.search({ seen: false }, { uid: true })) || []
    const messages = []
    if (total > 0) {
      const range = `${Math.max(1, total - limit + 1)}:*`
      for await (const m of client.fetch(range, { uid: true, flags: true, envelope: true, internalDate: true })) {
        messages.push({
          uid: m.uid,
          from: person(m.envelope.from?.[0]),
          subject: m.envelope.subject || 'Geen onderwerp',
          date: new Date(m.internalDate || m.envelope.date || 0).getTime(),
          unread: !m.flags.has('\\Seen')
        })
      }
    }
    messages.sort((a, b) => b.date - a.date)
    return { messages, unread: unseen.length }
  })
}

function getMessage(account, uid) {
  return withInbox(account, async client => {
    const found = await client.fetchOne(
      String(Number(uid)),
      { source: { maxLength: MAX_MESSAGE_BYTES }, envelope: true },
      { uid: true }
    )
    if (!found) throw new UserError('Deze e-mail staat niet meer in je inbox.')
    const mail = await simpleParser(found.source, { skipImageLinks: true })
    const id = found.envelope.messageId?.replace(/^<|>$/g, '')
    return {
      subject: found.envelope.subject || 'Geen onderwerp',
      from: person(found.envelope.from?.[0]),
      address: found.envelope.from?.[0]?.address || '',
      date: new Date(found.envelope.date || 0).getTime(),
      text: (mail.text || '').replace(/\n{3,}/g, '\n\n').trim(),
      attachments: mail.attachments.filter(a => !a.related).map(a => a.filename || 'Bijlage'),
      webLink:
        id && account.host === 'imap.gmail.com'
          ? `https://mail.google.com/mail/?authuser=${encodeURIComponent(account.user)}#search/${encodeURIComponent(`rfc822msgid:${id}`)}`
          : null
    }
  })
}

module.exports = { getMail, getMessage }
