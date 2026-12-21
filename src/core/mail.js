const { tr } = require('../shared/i18n')
const { ImapFlow } = require('imapflow')
const { simpleParser } = require('mailparser')
const { UserError } = require('./errors')

const MAX_MESSAGE_BYTES = 3 * 1024 * 1024

function explain(error, host) {
  if (error instanceof UserError) return error
  if (error.authenticationFailed) {
    return new UserError(
      tr('Inloggen lukt niet. Controleer je e-mailadres en gebruik een app-wachtwoord, niet je gewone wachtwoord.')
    )
  }
  if (error.code === 'ENOTFOUND') return new UserError(tr('Mailserver {0} is niet gevonden. Controleer de servernaam.', host))
  return new UserError(tr('Geen verbinding met je mail. Controleer je internet en probeer het opnieuw.'))
}

// Opent de inbox alleen-lezen, behalve als een bericht gelezen of ongelezen moet worden.
// Verder verandert het dashboard niets aan je mail.
async function withInbox(account, work, { write = false } = {}) {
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
    const lock = await client.getMailboxLock('INBOX', { readOnly: !write })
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

const person = address => address?.name || address?.address || tr('Onbekende afzender')

async function listMessages(client, range, options) {
  const messages = []
  for await (const m of client.fetch(range, { uid: true, flags: true, envelope: true, internalDate: true }, options)) {
    messages.push({
      uid: m.uid,
      from: person(m.envelope.from?.[0]),
      subject: m.envelope.subject || tr('Geen onderwerp'),
      date: new Date(m.internalDate || m.envelope.date || 0).getTime(),
      unread: !m.flags.has('\\Seen')
    })
  }
  return messages.sort((a, b) => b.date - a.date)
}

const MAX_FOUND = 25

// Zoekt in de hele inbox. Gmail heeft een eigen zoekfunctie, die ook delen van adressen en bijlagen kent.
function searchMail(account, text) {
  return withInbox(account, async client => {
    const query = client.capabilities.has('X-GM-EXT-1')
      ? { gmraw: text }
      : { or: [{ from: text }, { subject: text }, { body: text }] }
    const found = (await client.search(query, { uid: true })) || []
    if (found.length === 0) return []
    return listMessages(client, found.slice(-MAX_FOUND).join(), { uid: true })
  })
}

function getMail(account, limit = 25) {
  return withInbox(account, async client => {
    const total = client.mailbox.exists
    const unseen = (await client.search({ seen: false }, { uid: true })) || []
    const messages = total > 0 ? await listMessages(client, `${Math.max(1, total - limit + 1)}:*`) : []
    return { messages, unread: unseen.length }
  })
}

const SEEN = ['\\Seen']
const flag = (client, uid, read) =>
  client[read ? 'messageFlagsAdd' : 'messageFlagsRemove'](String(Number(uid)), SEEN, { uid: true })

function markMessage(account, uid, read) {
  return withInbox(
    account,
    async client => {
      if (!(await flag(client, uid, read))) throw new UserError(tr('Dit kon niet worden aangepast in je mailbox.'))
    },
    { write: true }
  )
}

// Met `markRead` staat het bericht daarna op gelezen, ook in je andere mailapps.
function getMessage(account, uid, { markRead } = {}) {
  return withInbox(account, async client => {
    const found = await client.fetchOne(
      String(Number(uid)),
      { source: { maxLength: MAX_MESSAGE_BYTES }, envelope: true },
      { uid: true }
    )
    if (!found) throw new UserError(tr('Deze e-mail staat niet meer in je inbox.'))
    // Lukt markeren niet, dan is lezen nog steeds nuttig.
    const read = markRead ? Boolean(await flag(client, uid, true).catch(() => false)) : false
    const mail = await simpleParser(found.source, { skipTextToHtml: true })
    const id = found.envelope.messageId?.replace(/^<|>$/g, '')
    // Sommige afzenders sturen opmaak als gewone tekst.
    const text = mail.text || ''
    const html = mail.html || (/<(html|body|table|div)[\s>]/i.test(text) ? text : '')
    return {
      read,
      html,
      subject: found.envelope.subject || tr('Geen onderwerp'),
      from: person(found.envelope.from?.[0]),
      address: found.envelope.from?.[0]?.address || '',
      date: new Date(found.envelope.date || 0).getTime(),
      text: text.replace(/\n{3,}/g, '\n\n').trim(),
      attachments: mail.attachments.filter(a => !a.related).map(a => a.filename || tr('Bijlage')),
      webLink:
        id && account.host === 'imap.gmail.com'
          ? `https://mail.google.com/mail/?authuser=${encodeURIComponent(account.user)}#search/${encodeURIComponent(`rfc822msgid:${id}`)}`
          : null
    }
  }, { write: markRead })
}

module.exports = { getMail, getMessage, markMessage, searchMail }
