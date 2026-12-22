const { tr } = require('../shared/i18n')
const { ImapFlow } = require('imapflow')
const { simpleParser } = require('mailparser')
const { UserError } = require('./errors')
const { cleanName, sendMail, senderOf } = require('./send-mail')

const SEEN = ['\\Seen']
const MAX_MESSAGE_BYTES = 3 * 1024 * 1024
const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024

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

// Opent je inbox (of een andere map) alleen-lezen, behalve als er iets moet veranderen.
async function withInbox(account, work, { write = false, to } = {}) {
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
    const lock = await client.getMailboxLock(to ? await findFolder(client, to) : 'INBOX', { readOnly: !write })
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

const addressesOf = list => (list || []).map(a => a.address).filter(Boolean)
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

// Waar mail heen gaat. Mailservers noemen die mappen verschillend, maar de meeste zeggen waar ze voor dienen.
const FOLDERS = {
  archive: { use: '\\Archive', name: /^(archive|archief)$/i, missing: () => tr('Je mailbox heeft geen map voor je archief.') },
  trash: { use: '\\Trash', name: /^(trash|deleted( items| messages)?|bin|prullenbak|prullenmand|verwijderde items)$/i, missing: () => tr('Je mailbox heeft geen prullenbak.') },
  sent: { use: '\\Sent', name: /^(sent( items| messages)?|verzonden( items)?)$/i, missing: () => '' }
}

// Bij Gmail is archiveren: uit je inbox, en alleen nog in "Alle e-mail".
function pickFolder(folders, to) {
  const { use, name } = FOLDERS[to]
  const by = wanted => folders.find(f => f.specialUse === wanted)
  return (by(use) || (to === 'archive' && by('\\All')) || folders.find(f => name.test(f.name)))?.path
}

async function findFolder(client, to) {
  if (!Object.hasOwn(FOLDERS, to)) throw new UserError(tr('Deze map bestaat niet.'))
  const path = pickFolder(await client.list(), to)
  if (!path) throw new UserError(FOLDERS[to].missing())
  return path
}

const NOT_CHANGED = () => new UserError(tr('Dit kon niet worden aangepast in je mailbox.'))

// Verplaatst een bericht naar je archief of prullenbak. `undo` is het nummer daar, om het terug te halen.
async function moveMessage(account, uid, to) {
  if (!['archive', 'trash'].includes(to)) throw new UserError(tr('Deze map bestaat niet.'))
  return withInbox(
    account,
    async client => {
      const moved = await client.messageMove(String(Number(uid)), await findFolder(client, to), { uid: true })
      if (!moved) throw NOT_CHANGED()
      const undo = moved.uidMap?.get(Number(uid)) || null
      if (!undo && client.capabilities.has('UIDPLUS')) throw new UserError(tr('Deze e-mail staat niet meer in je inbox.'))
      return { to, undo }
    },
    { write: true }
  )
}

function restoreMessage(account, uid, from) {
  return withInbox(
    account,
    async client => {
      if (!(await client.messageMove(String(Number(uid)), 'INBOX', { uid: true }))) throw NOT_CHANGED()
    },
    { write: true, to: from }
  )
}

// Hoeveel ongelezen mails er zijn, in totaal en ouder dan een week of een maand.
const AGES = [0, 7, 30]
const unreadOlder = (client, days) =>
  client.search({ seen: false, ...(days > 0 && { before: new Date(Date.now() - days * 86400000) }) }, { uid: true }).then(found => found || [])

function countUnread(account) {
  return withInbox(account, async client => {
    const counts = []
    for (const days of AGES) counts.push({ days, count: (await unreadOlder(client, days)).length })
    return counts
  })
}

// Zet alles wat ouder is op gelezen, en geeft de nummers terug om het ongedaan te maken.
function markAllRead(account, days) {
  return withInbox(
    account,
    async client => {
      const uids = await unreadOlder(client, AGES.includes(days) ? days : 0)
      if (uids.length > 0 && !(await client.messageFlagsAdd(uids, SEEN, { uid: true, silent: true }))) throw NOT_CHANGED()
      return uids
    },
    { write: true }
  )
}

function markUnread(account, uids) {
  return withInbox(
    account,
    async client => {
      const known = uids.map(Number).filter(Number.isInteger)
      if (known.length > 0 && !(await client.messageFlagsRemove(known, SEEN, { uid: true, silent: true }))) throw NOT_CHANGED()
    },
    { write: true }
  )
}

// Verstuurt een nieuwe mail, of een antwoord op `uid`. Mislukt er daarna iets, dan is de mail wel weg.
async function sendMessage(account, input, name) {
  const { uid, forward } = input
  let original = {}
  if (forward?.parts?.length > 0) {
    const files = await withInbox(account, async client => {
      const found = await client.fetchOne(String(Number(forward.uid)), { bodyStructure: true }, { uid: true })
      const wanted = attachmentsOf(found?.bodyStructure).filter(a => forward.parts.includes(a.part))
      if (wanted.length < forward.parts.length) throw new UserError(tr('Deze bijlage bestaat niet meer.'))
      const list = []
      for (const file of wanted) list.push({ ...file, content: await download(client, forward.uid, file.part) })
      return list
    })
    input = { ...input, files: [...(input.files || []), ...files] }
  }
  if (uid) {
    original = await withInbox(account, async client => {
      const found = await client.fetchOne(String(Number(uid)), { envelope: true, headers: ['references'] }, { uid: true })
      const references = found?.headers?.toString().replace(/^references:/i, '').replace(/\s+/g, ' ').trim()
      return found ? { messageId: found.envelope.messageId, references } : {}
    })
  }
  const { raw, rejected } = await sendMail(account, input, { name, ...original })
  try {
    await withInbox(
      account,
      async client => {
        if (uid) await client.messageFlagsAdd(String(Number(uid)), ['\\Answered', ...SEEN], { uid: true })
        // Gmail bewaart verzonden mail zelf; andere diensten niet.
        const sent = account.host !== 'imap.gmail.com' && pickFolder(await client.list(), 'sent')
        if (sent) await client.append(sent, raw, SEEN)
      },
      { write: true }
    )
    return { saved: true, rejected }
  } catch {
    return { saved: false, rejected }
  }
}

// De bijlagen volgens de opbouw van het bericht, zonder ze op te halen. Plaatjes die in de tekst zelf staan, tellen niet mee.
function attachmentsOf(node, inText = false) {
  if (!node) return []
  const type = node.type || 'application/octet-stream'
  if (type.startsWith('multipart/')) return (node.childNodes || []).flatMap(child => attachmentsOf(child, type === 'multipart/related'))
  const name = node.dispositionParameters?.filename || node.parameters?.name || (type === 'message/rfc822' && node.envelope?.subject && `${node.envelope.subject}.eml`)
  if (node.disposition !== 'attachment' && ((inText && node.id) || (!name && /^text\/(plain|html)$/.test(type)))) return []
  const size = node.encoding === 'base64' ? Math.round(node.size * 0.73) : node.size // onderweg is een bestand groter
  return [{ part: node.part || '1', type, size: size || 0, name: cleanName(name) }]
}

const DOWNLOAD = { uid: true, decodeText: false, maxBytes: MAX_ATTACHMENT_BYTES + 1 }

async function download(client, uid, part) {
  if (!/^\d+(\.\d+)*$/.test(part)) throw new UserError(tr('Deze bijlage bestaat niet meer.'))
  const { content } = await client.download(String(Number(uid)), String(part), DOWNLOAD)
  if (!content) throw new UserError(tr('Deze bijlage bestaat niet meer.'))
  const chunks = []
  for await (const chunk of content) chunks.push(chunk)
  const data = Buffer.concat(chunks)
  if (data.length > MAX_ATTACHMENT_BYTES) throw new UserError(tr('Deze bijlage is te groot om hier te openen. Open de mail in je mailapp.'))
  return data
}

const getAttachment = (account, uid, part) => withInbox(account, async client => (await download(client, uid, part)).toString('base64'))

// Met `markRead` staat het bericht daarna op gelezen, ook in je andere mailapps.
function getMessage(account, uid, { markRead } = {}) {
  return withInbox(account, async client => {
    const found = await client.fetchOne(
      String(Number(uid)),
      { source: { maxLength: MAX_MESSAGE_BYTES }, envelope: true, bodyStructure: true },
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
      replyTo: addressesOf(found.envelope.replyTo?.length ? found.envelope.replyTo : found.envelope.from),
      others: addressesOf([...(found.envelope.to || []), ...(found.envelope.cc || [])]).filter(a => ![account.user, senderOf(account)].some(own => own.toLowerCase() === a.toLowerCase())),
      attachments: attachmentsOf(found.bodyStructure),
      webLink:
        id && account.host === 'imap.gmail.com'
          ? `https://mail.google.com/mail/?authuser=${encodeURIComponent(account.user)}#search/${encodeURIComponent(`rfc822msgid:${id}`)}`
          : null
    }
  }, { write: markRead })
}

module.exports = { attachmentsOf, countUnread, getAttachment, getMail, getMessage, markAllRead, markMessage, markUnread, moveMessage, pickFolder, restoreMessage, searchMail, sendMessage }
