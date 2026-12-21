const test = require('node:test')
const assert = require('node:assert/strict')
const { getNews, findFeed, parseFeed } = require('../src/core/news')

const rss = `<?xml version="1.0"?><rss version="2.0"><channel><title>Krant</title>
<item><title>A &amp; B &#8211; caf&eacute;</title><link>https://k.nl/1</link>
<description><![CDATA[<p>Eerste <b>zin</b>.</p><script>x()</script>]]></description>
<pubDate>Mon, 21 Dec 2026 10:00:00 +0100</pubDate><enclosure type="image/jpeg" url="https://k.nl/1.jpg"/></item>
<item><title>Fout</title><link>javascript:alert(1)</link></item></channel></rss>`
const atom = `<feed xmlns="http://www.w3.org/2005/Atom"><title>Blog</title><entry><title type="html">Nieuwer</title>
<link rel="self" href="https://b.nl/self"/><link rel="alternate" href="https://b.nl/2"/>
<updated>2026-12-21T12:00:00Z</updated><summary>Tekst</summary></entry></feed>`

const web = pages => async url => (pages[url] ? new Response(pages[url]) : new Response('', { status: 500 }))

test('RSS wordt schone tekst en onveilige links vallen weg', () => {
  const { title, items } = parseFeed(rss)
  assert.equal(title, 'Krant')
  assert.equal(items.length, 1)
  assert.equal(items[0].title, 'A & B – café')
  assert.equal(items[0].summary, 'Eerste zin.')
  assert.equal(items[0].image, 'https://k.nl/1.jpg')
})

test('bronnen worden gemengd op tijd en één kapotte bron stopt de rest niet', async () => {
  const feeds = ['k', 'b', 'stuk'].map(n => ({ name: n, url: `https://${n}.nl/` }))
  const { items, errors } = await getNews(feeds, web({ 'https://k.nl/': rss, 'https://b.nl/': atom }))
  assert.deepEqual(items.map(i => i.link), ['https://b.nl/2', 'https://k.nl/1'])
  assert.deepEqual(errors.map(e => e.name), ['stuk'])
})

test('een gewone website leidt naar de feed', async () => {
  const html = '<link rel="alternate" type="application/rss+xml" href="/feed.xml">'
  const found = await findFeed('krant.nl', web({ 'https://krant.nl/': html, 'https://krant.nl/feed.xml': rss }))
  assert.deepEqual(found, { url: 'https://krant.nl/feed.xml', name: 'Krant' })
  await assert.rejects(findFeed('x.nl', web({ 'https://x.nl/': '<p>hoi</p>' })), /geen nieuwsfeed/)
  await assert.rejects(findFeed('file:///etc/passwd', web({})), /https/)
})
