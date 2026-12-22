const { tr } = require('./i18n')

const ADDRESS = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/

// "Noor <noor@x.be>, jan@x.be" wordt ['noor@x.be', 'jan@x.be']; wat geen adres is, komt in `wrong`.
function addresses(text) {
  const parts = String(text || '')
    .split(/[,;\n]+/)
    .map(part => (part.match(/<([^<>]+)>\s*$/)?.[1] || part).trim())
    .filter(Boolean)
  return { list: [...new Set(parts.filter(p => ADDRESS.test(p)))], wrong: parts.filter(p => !ADDRESS.test(p)) }
}

const MAX_ATTACHED = 12 * 1024 * 1024 // samen; onderweg wordt dat een derde meer en veel mailservers stoppen bij 20 MB

const forwardSubject = subject => (/^\s*(fwd?|doorgestuurd)\s*:/i.test(subject) ? subject.trim() : `Fwd: ${subject.trim()}`)

// Het bericht dat je doorstuurt, met erbij van wie het kwam.
const forwarded = ({ from, address, date, subject, text }) =>
  `\n\n${tr('Doorgestuurd bericht')}\n${tr('Van: {0}', address ? `${from} <${address}>` : from)}\n${tr('Datum: {0}', date)}\n${tr('Onderwerp: {0}', subject)}\n\n${text}`

// Schrijf je over een bijlage, dan hoort er een bij.
const speaksOfFile = text => /\b(bijlagen?|bijgevoegde?|attach(ed|ment|ments))\b/i.test(text)

const replySubject = subject => (/^\s*(re|antw)\s*:/i.test(subject) ? subject.trim() : `Re: ${subject.trim()}`)

// Het oorspronkelijke bericht onder je antwoord, zoals elke mailapp het doet.
const quote = ({ from, date, text }) =>
  text ? `\n\n${tr('Op {0} schreef {1}:', date, from)}\n${text.split('\n').map(line => (line ? `> ${line}` : '>')).join('\n')}` : ''

module.exports = { MAX_ATTACHED, addresses, forwardSubject, forwarded, speaksOfFile, quote, replySubject }
