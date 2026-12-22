// Haalt de tekst van een bericht op, zonder de bijlagen. Die komen pas als je ze opent.
const { simpleParser } = require('mailparser')

const SMALL = 300 * 1024 // tot hier halen we alles in één keer op: dat is sneller dan stuk per stuk
const MAX_PART = 3 * 1024 * 1024
const MAX_IMAGES = 6 * 1024 * 1024

const escape = text => text.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])

// Welke stukken de tekst vormen, en welke plaatjes erin horen.
function pickParts(node) {
  const texts = []
  const images = []
  const walk = (at, alternative) => {
    const type = at.type || ''
    if (type.startsWith('multipart/')) {
      const kids = at.childNodes || []
      if (type !== 'multipart/alternative') return kids.forEach(kid => walk(kid, alternative))
      const group = {}
      kids.forEach(kid => walk(kid, group))
      return texts.push(group)
    }
    const kind = { 'text/html': 'html', 'text/plain': 'text' }[type]
    if (kind && at.disposition !== 'attachment' && !at.dispositionParameters?.filename && !at.parameters?.name) {
      if (!alternative) texts.push({ [kind]: [at] })
      else (alternative[kind] ||= []).push(at)
    } else if (type.startsWith('image/') && at.id) images.push(at)
    return undefined
  }
  if (node) walk(node, null)
  return { texts, images }
}

async function fetchPart(client, uid, node, options) {
  const { content } = await client.download(String(uid), node.part || '1', { uid: true, maxBytes: MAX_PART, ...options })
  const chunks = []
  if (content) for await (const chunk of content) chunks.push(chunk)
  return Buffer.concat(chunks)
}

async function readParts(client, uid, structure) {
  const { texts, images } = pickParts(structure)
  const all = async (nodes = []) => {
    const list = []
    for (const node of nodes) list.push((await fetchPart(client, uid, node)).toString('utf8'))
    return list.join('\n')
  }
  let html = ''
  let text = ''
  for (const group of texts) {
    const plain = await all(group.text)
    const rich = await all(group.html)
    text += (text && plain ? '\n' : '') + plain
    html += rich || (texts.some(g => g.html) && plain ? `<p style="white-space:pre-wrap">${escape(plain)}</p>` : '')
  }
  let room = MAX_IMAGES
  for (const image of images) {
    const cid = `cid:${image.id.replace(/^<|>$/g, '')}`
    if (!html.includes(cid) || image.size > Math.min(MAX_PART, room)) continue
    room -= image.size
    const data = await fetchPart(client, uid, image, { decodeText: false })
    html = html.split(cid).join(`data:${image.type};base64,${data.toString('base64')}`)
  }
  return { html, text }
}

// Geeft null als het bericht weg is.
async function readBody(client, uid) {
  const found = await client.fetchOne(String(uid), { source: { maxLength: SMALL }, size: true, envelope: true, bodyStructure: true }, { uid: true })
  if (!found) return null
  const { envelope, bodyStructure } = found
  const { html, text } = found.size > SMALL || !(found.size > 0) ? await readParts(client, uid, bodyStructure) : await simpleParser(found.source, { skipTextToHtml: true })
  return { envelope, bodyStructure, html: html || '', text: text || '' }
}

module.exports = { pickParts, readBody, SMALL }
