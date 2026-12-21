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

const replySubject = subject => (/^\s*(re|antw)\s*:/i.test(subject) ? subject.trim() : `Re: ${subject.trim()}`)

// Het oorspronkelijke bericht onder je antwoord, zoals elke mailapp het doet.
const quote = ({ from, date, text }) =>
  text ? `\n\n${tr('Op {0} schreef {1}:', date, from)}\n${text.split('\n').map(line => (line ? `> ${line}` : '>')).join('\n')}` : ''

module.exports = { addresses, quote, replySubject }
