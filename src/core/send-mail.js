const { tr } = require('../shared/i18n')
const nodemailer = require('nodemailer')
const MailComposer = require('nodemailer/lib/mail-composer')
const { MAX_ATTACHED, addresses } = require('../shared/reply')
const { UserError } = require('./errors')

const MAX_TO = 50
const MAX_FILES = 20
const TIMEOUT = 15000
const KNOWN = {
  'imap.gmail.com': [{ host: 'smtp.gmail.com', port: 465 }],
  'imap.mail.me.com': [{ host: 'smtp.mail.me.com', port: 587 }]
}

// Versturen gaat via een andere server dan lezen. Bij onbekende diensten heet die bijna altijd smtp.
function smtpServers(account) {
  if (account.smtp) return [].concat(account.smtp)
  const host = account.host.replace(/^(imap4?|mail)\./i, 'smtp.')
  return KNOWN[account.host] || [{ host, port: 465 }, { host, port: 587 }]
}

const senderOf = account => (account.user.includes('@') || account.host !== 'imap.mail.me.com' ? account.user : `${account.user}@icloud.com`)

// Viel de lijn weg terwijl het bericht vertrok, dan weten we niet of het aankwam.
const unsure = () => new UserError(tr('De verbinding viel weg tijdens het versturen. Kijk eerst bij je verzonden mail of hij vertrokken is, anders krijgt iemand hem dubbel.'))

const connection = error => ['ECONNECTION', 'ESOCKET', 'ETIMEDOUT', 'EDNS', 'ECONNREFUSED', 'ENOTFOUND'].includes(error.code) && !error.responseCode

function explain(error) {
  if (error.code === 'EAUTH') return new UserError(tr('Je mailserver laat je niet versturen met dit wachtwoord. Koppel je e-mail opnieuw bij Instellingen.'))
  if (error.code === 'EENVELOPE') return new UserError(tr('Je mailserver weigert een van de adressen. Controleer ze en probeer het opnieuw.'))
  if (connection(error)) return new UserError(tr('Geen verbinding met de server om te versturen. Je bericht is niet verstuurd.'))
  return new UserError(tr('Je mailserver nam het bericht niet aan. Het is niet verstuurd.'))
}

const list = (input, name) => {
  const { list, wrong } = addresses(input)
  if (wrong.length > 0) throw new UserError(tr('{0} is geen e-mailadres.', wrong[0]))
  if (list.length > MAX_TO) throw new UserError(tr('Dat zijn te veel ontvangers in één keer.'))
  return { [name]: list }
}

// Een bestandsnaam zonder mappen of onzichtbare tekens.
const cleanName = name => String(name || '').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/[\\/]/g, '-').trim().slice(-150) || tr('Bijlage')

// Alleen wat er zelf meekomt: nooit een pad of adres dat de server zou ophalen.
function attached(files) {
  const found = (Array.isArray(files) ? files : []).map(({ name, type, data, content }) => ({
    filename: cleanName(name),
    contentType: /^[\w.+-]+\/[\w.+-]+$/.test(type) && !type.startsWith('message/') ? type : 'application/octet-stream',
    content: Buffer.isBuffer(content) ? content : Buffer.from(String(data || ''), 'base64')
  }))
  if (found.length > MAX_FILES) throw new UserError(tr('Dat zijn te veel bijlagen in één keer.'))
  if (found.reduce((sum, f) => sum + f.content.length, 0) > MAX_ATTACHED) throw new UserError(tr('Je bijlagen zijn samen te groot. Stuur er minder in één keer.'))
  return found
}

// Maakt het bericht en verstuurt het. Geeft de ruwe tekst terug voor je map met verzonden mail, en wie het niet kreeg.
async function sendMail(account, input, { name = '', messageId, references } = {}) {
  const from = senderOf(account)
  if (addresses(from).list.length !== 1) throw new UserError(tr('Versturen kan alleen als je gebruikersnaam een e-mailadres is.'))
  const mail = {
    from: name ? { name, address: from } : from,
    ...list(input.to, 'to'),
    ...list(input.cc, 'cc'),
    subject: String(input.subject || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 500),
    text: String(input.text || '').slice(0, 200000),
    attachments: attached(input.files),
    ...(messageId && { inReplyTo: messageId, references: [references, messageId].filter(Boolean).join(' ') })
  }
  if (mail.to.length + mail.cc.length === 0) throw new UserError(tr('Vul in naar wie je mail gaat.'))
  if (!mail.text.trim() && mail.attachments.length === 0) throw new UserError(tr('Je bericht is nog leeg.'))
  const composed = new MailComposer(mail).compile()
  const raw = await composed.build()
  const envelope = { from, to: [...mail.to, ...mail.cc] }

  const servers = smtpServers(account)
  for (const [i, { host, port, secure = port === 465, plain }] of servers.entries()) {
    const transport = nodemailer.createTransport({
      host,
      port,
      secure,
      requireTLS: !secure && !plain, // nooit een wachtwoord over een open lijn
      ignoreTLS: Boolean(plain),
      auth: { user: account.user, pass: account.password },
      connectionTimeout: TIMEOUT,
      greetingTimeout: TIMEOUT,
      socketTimeout: 60000
    })
    try {
      await transport.verify()
    } catch (error) {
      transport.close()
      // Alleen bij geen verbinding een andere poort proberen; er is dan nog niets verstuurd.
      if (connection(error) && i < servers.length - 1) continue
      throw explain(error)
    }
    try {
      const { rejected = [] } = await transport.sendMail({ envelope, raw })
      return { raw, rejected }
    } catch (error) {
      throw connection(error) ? unsure() : explain(error)
    } finally {
      transport.close()
    }
  }
}

module.exports = { cleanName, sendMail, senderOf, smtpServers }
