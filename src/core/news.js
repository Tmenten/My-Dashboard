const { tr } = require('../shared/i18n')
const { XMLParser } = require('fast-xml-parser')
const { decodeHTML } = require('entities')
const { UserError } = require('./errors')
const { fetchText, parseUrl } = require('./fetch-text')

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  parseTagValue: false,
  parseAttributeValue: false,
  processEntities: false // we vertalen tekens als &amp; zelf in plainText()
})

const list = value => (value === undefined ? [] : Array.isArray(value) ? value : [value])
const raw = value => (value && typeof value === 'object' ? value['#text'] || '' : value || '')

function plainText(value) {
  const stripped = decodeHTML(String(raw(value)))
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/?(a|b|i|em|strong|span|u|sup|sub)\b[^>]*>/gi, '')
    .replace(/<\/?[a-z!][^>]*>/gi, ' ')
  return decodeHTML(stripped).replace(/\s+/g, ' ').trim()
}

function shorten(text, max = 220) {
  if (text.length <= max) return text
  const cut = text.lastIndexOf(' ', max)
  return `${text.slice(0, cut > 0 ? cut : max).replace(/[\s.,;:…-]+$/, '')}…`
}

function webLink(value) {
  try {
    const url = new URL(decodeHTML(String(raw(value))).trim())
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null
  } catch {
    return null
  }
}

function imageOf(item) {
  const candidates = [...list(item['media:thumbnail']), ...list(item['media:content']), ...list(item.enclosure)]
  const image = candidates.find(c => {
    const type = c['@type'] || ''
    return c['@url'] && (type ? type.startsWith('image/') : c['@medium'] !== 'video')
  })
  const url = image && webLink(image['@url'])
  return url && url.startsWith('https:') ? url : null
}

function atomLink(entry) {
  const links = list(entry.link)
  const best = links.find(l => !l['@rel'] || l['@rel'] === 'alternate') || links[0]
  return best && webLink(best['@href'])
}

function parseFeed(xml) {
  let doc
  try {
    doc = parser.parse(xml)
  } catch {
    doc = {}
  }
  const rdf = doc['rdf:RDF']
  const channel = doc.rss?.channel || rdf?.channel
  const atom = doc.feed
  if (!channel && !atom) throw new UserError(tr('Op dit adres staat geen nieuwsfeed.'))

  const entries = atom ? list(atom.entry) : list(rdf ? rdf.item : channel.item)
  const items = entries.map(entry => {
    const date = Date.parse(raw(entry.pubDate || entry['dc:date'] || entry.published || entry.updated))
    return {
      title: plainText(entry.title),
      link: atom ? atomLink(entry) : webLink(entry.link) || webLink(entry.guid),
      summary: shorten(plainText(entry.description || entry.summary)),
      date: Number.isNaN(date) ? null : date,
      image: imageOf(entry)
    }
  })
  return {
    title: plainText((atom || channel).title),
    items: items.filter(item => item.title && item.link)
  }
}

// Zoekt op een gewone webpagina naar de verwijzing naar de nieuwsfeed.
function findFeedLink(html, base) {
  for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
    if (!/type=["']?application\/(rss|atom)\+xml/i.test(tag)) continue
    const href = /href=["']([^"']+)["']/i.exec(tag)?.[1]
    if (href) return new URL(decodeHTML(href), base).href
  }
  return null
}

async function findFeed(input, fetchImpl) {
  const url = parseUrl(input)
  const text = await fetchText(url, fetchImpl)
  try {
    return { url, name: parseFeed(text).title || new URL(url).hostname }
  } catch (error) {
    const link = findFeedLink(text, url)
    if (!link) {
      throw new UserError(tr('Op dit adres staat geen nieuwsfeed. Zoek op de website naar "RSS" en plak dat adres.'))
    }
    const feed = parseFeed(await fetchText(link, fetchImpl))
    return { url: link, name: feed.title || new URL(link).hostname }
  }
}

async function getNews(feeds, fetchImpl) {
  const errors = []
  const results = await Promise.all(
    feeds.map(async feed => {
      try {
        const { items } = parseFeed(await fetchText(feed.url, fetchImpl))
        return items.slice(0, 30).map(item => ({ ...item, source: feed.name }))
      } catch (error) {
        errors.push({ name: feed.name, message: error.message })
        return []
      }
    })
  )
  const seen = new Set()
  const items = results
    .flat()
    .filter(item => !seen.has(item.link) && seen.add(item.link))
    .sort((a, b) => (b.date || 0) - (a.date || 0))
    .slice(0, 60)
  return { items, errors }
}

module.exports = { getNews, findFeed, parseFeed }
