// Toont een nieuwsbrief met opmaak én met trucs die niets mogen uithalen. De mailserver is nagebootst.
const assert = require('node:assert/strict')

const LONG = `https://volg.voorbeeld.be/klik?code=${'a1b2c3'.repeat(20)}`
const PIXEL = Buffer.from('R0lGODlhAQABAIAAAP///wAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==', 'base64')
const attack = "window.hacked=1;window.top.hacked=1;window.top.document.title='gekraakt'"

const newsletter = `<!doctype html><html><head>
<style>body{margin:0;background:#eef2f7} .knop{background:#d3202e;color:#fff;padding:14px 26px;border-radius:8px;text-decoration:none;font-weight:bold}
h1{font-family:Georgia,serif;color:#12305c;margin:0 0 12px}</style>
<meta http-equiv="refresh" content="0;url=https://kwaad.voorbeeld.be/">
<script>${attack}</script></head>
<body onload="${attack}"><table width="640" align="center" cellpadding="0" cellspacing="0" style="background:#fff">
<tr><td colspan="2"><img src="http://foto.voorbeeld.be/kop.png" width="640" height="220" alt="Winterfoto" onerror="${attack}"></td></tr>
<tr><td colspan="2" style="padding:28px"><h1>Winterkorting</h1><p style="font-size:17px;color:#444">Alles voor een warme winter, deze week met <b>20% korting</b>.</p>
<p><a class="knop" href="https://winkel.voorbeeld.be/actie">Bekijk de actie</a></p></td></tr>
<tr><td width="320" style="padding:18px;background:#fdf1dc">Sjaal<br><b>€ 19,95</b></td><td width="320" style="padding:18px;background:#dff3e6">Muts<br><b>€ 14,95</b></td></tr>
<tr><td colspan="2" style="padding:18px;font-size:12px;color:#888"><a href="javascript:${attack}">Uitschrijven</a></td></tr></table>
<iframe src="https://kwaad.voorbeeld.be/frame"></iframe><form action="https://kwaad.voorbeeld.be/"><input name="wachtwoord"></form>
<svg onload="${attack}"><script>${attack}</script></svg>
<img src="https://foto.voorbeeld.be/volg.gif" width="1" height="1"></body></html>`

const messages = [
  { uid: 1, from: 'Winkel', subject: 'Winterkorting', unread: true, body: { html: newsletter, text: '' } },
  { uid: 2, from: 'Dienst', subject: 'Bevestig je adres', unread: true, body: { html: '', text: `Klik hier: ${LONG}\n\nGroeten` } }
]

async function checkMail(page, shot = () => {}) {
  const requested = []
  let mailImages = true
  const reply = (route, data) => route.fulfill({ json: { ok: true, data } })
  await page.context().route(/voorbeeld\.be/, route => {
    requested.push(route.request().url())
    return route.fulfill({ contentType: 'image/gif', body: PIXEL })
  })
  await page.route('**/api/mail', route =>
    reply(route, { unread: 2, messages: messages.map(({ body, ...m }) => ({ ...m, date: Date.now() })) })
  )
  await page.route('**/api/message', route => {
    const { body } = messages.find(m => m.uid === route.request().postDataJSON())
    return reply(route, { address: 'info@voorbeeld.be', attachments: [], webLink: null, read: false, ...body })
  })
  await page.route('**/api/settings', async route => {
    const json = await (await route.fetch()).json()
    json.data.prefs.mailImages = mailImages
    return route.fulfill({ json })
  })
  const open = async name => {
    await page.reload()
    const tab = page.locator(':is(.tabbar, .topnav) button', { hasText: 'E-mail' })
    await page.locator('.panel, .widget').first().waitFor()
    if (await tab.count()) await tab.click()
    await page.getByRole('button', { name }).click()
  }

  await open(/Winterkorting/)
  const mail = page.frameLocator('.mail-frame iframe')
  await mail.getByRole('heading', { name: 'Winterkorting' }).waitFor()
  await page.waitForTimeout(1200)
  await shot('mail-opmaak')
  assert.equal(await page.evaluate(() => window.hacked), undefined)
  assert.equal(await page.title(), 'Mijn Dashboard')
  assert.deepEqual([...new Set(requested)], ['https://foto.voorbeeld.be/kop.png'])
  assert.equal(await mail.locator('iframe, script, input, [onload], [onerror]').count(), 0)
  assert.equal(await mail.getByText('Uitschrijven').getAttribute('href'), null)
  assert.equal(await mail.locator('.knop').evaluate(e => getComputedStyle(e).backgroundColor), 'rgb(211, 32, 46)')
  const box = await page.locator('.mail-frame').boundingBox()
  const inner = await mail.locator('table').boundingBox()
  assert.ok(inner.width <= box.width + 1, `mail te breed: ${inner.width} in ${box.width}`)
  assert.ok(box.height + 2 >= inner.height && inner.height > 200, `hoogte ${box.height} voor ${inner.height}`)

  // Een link opent apart en raakt het dashboard niet.
  if (!process.versions.electron) {
    const popup = page.context().waitForEvent('page')
    await mail.locator('.knop').click()
    assert.match((await popup).url(), /winkel\.voorbeeld\.be|about:blank/)
    await (await popup).close()
  }

  // Zonder afbeeldingen, en dan alsnog
  mailImages = false
  requested.length = 0
  await open(/Winterkorting/)
  await mail.getByRole('heading', { name: 'Winterkorting' }).waitFor()
  await page.waitForTimeout(500)
  assert.deepEqual(requested, [])
  await page.getByRole('button', { name: 'Afbeeldingen tonen' }).click()
  await page.waitForTimeout(700)
  assert.deepEqual([...new Set(requested)], ['https://foto.voorbeeld.be/kop.png'])

  await open(/Bevestig je adres/)
  const link = page.locator('.message-text a')
  assert.equal(await link.innerText(), 'volg.voorbeeld.be/...')
  assert.equal(await link.getAttribute('href'), LONG)
  await shot('mail-tekst')
}

module.exports = { checkMail, newsletter }
