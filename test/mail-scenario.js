// Toont een nieuwsbrief met opmaak én met trucs die niets mogen uithalen. De mailserver is nagebootst.
const assert = require('node:assert/strict')
const fs = require('node:fs')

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
  { uid: 1, from: 'Winkel', address: 'winkel@voorbeeld.be', kind: 'bulk', subject: 'Winterkorting', unread: true, body: { html: newsletter, text: '' } },
  { uid: 2, from: 'Dienst', address: 'info@voorbeeld.be', kind: 'normal', subject: 'Bevestig je adres', unread: true, body: { html: '', text: `Klik hier: ${LONG}\n\nGroeten` } }
]

async function checkMail(page, shot = () => {}) {
  const requested = []
  let mailImages = true
  const reply = (route, data) => route.fulfill({ json: { ok: true, data } })
  await page.context().route(/voorbeeld\.be/, route => {
    requested.push(route.request().url())
    return route.fulfill({ contentType: 'image/gif', body: PIXEL })
  })
  let inbox = messages
  const calls = []
  await page.route('**/api/mail', route =>
    reply(route, { unread: inbox.length, messages: inbox.map(({ body, ...m }) => ({ ...m, date: Date.now() })) })
  )
  await page.route('**/api/message', route => {
    const { body } = messages.find(m => m.uid === route.request().postDataJSON())
    return reply(route, { address: 'info@voorbeeld.be', replyTo: ['info@voorbeeld.be'], others: ['noor@voorbeeld.be'], subject: 'Vraag', attachments: [{ part: '2', name: 'Verslag.pdf', type: 'application/pdf', size: 1500000 }], webLink: null, read: false, ...body })
  })
  await page.route('**/api/attachment', route => {
    calls.push(['attachment', route.request().postDataJSON()])
    return reply(route, Buffer.from('inhoud').toString('base64'))
  })
  await page.route(/api\/(moveMessage|restoreMessage|sendMessage|countUnread|markAllRead)$/, route => {
    const name = new URL(route.request().url()).pathname.slice(5)
    const input = route.request().postDataJSON()
    calls.push([name, input])
    if (name === 'moveMessage') inbox = messages.filter(m => m.uid !== input.uid)
    if (name === 'restoreMessage') inbox = messages
    const answers = { moveMessage: { to: input?.to, undo: 77 }, sendMessage: { saved: true }, countUnread: [{ days: 0, count: 2314 }, { days: 7, count: 2290 }, { days: 30, count: 2100 }], markAllRead: [1, 2] }
    return reply(route, answers[name] ?? null)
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
    await page.locator('.mail summary', { hasText: 'Reclame en nieuwsbrieven (1)' }).click() // staat apart, onderaan
    await page.getByRole('button', { name }).click()
  }

  await open(/Winterkorting/)
  const mail = page.frameLocator('.mail-frame iframe')
  await mail.getByRole('heading', { name: 'Winterkorting' }).waitFor()
  await page.waitForTimeout(1200)
  await shot('mail-opmaak')
  assert.equal(await page.evaluate(() => window.hacked), undefined)
  assert.equal(await page.title(), 'E-mail | Mijn Dashboard')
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

  // Een bijlage komt pas binnen als je erop tikt
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: /Verslag\.pdf/ }).click()
  const file = await downloading
  assert.equal(file.suggestedFilename(), 'Verslag.pdf')
  assert.equal(fs.readFileSync(await file.path(), 'utf8'), 'inhoud')
  assert.deepEqual(calls.splice(0), [['attachment', { uid: 2, part: '2' }]])

  // Antwoorden: wat je typt blijft bewaard tot het verstuurd is
  const button = name => page.getByRole('button', { name, exact: true })
  await button('Allen beantwoorden').click()
  assert.equal(await page.getByRole('textbox', { name: 'Aan' }).inputValue(), 'info@voorbeeld.be')
  assert.equal(await page.getByLabel('Kopie').inputValue(), 'noor@voorbeeld.be')
  await page.getByLabel('Bericht', { exact: true }).fill('Bedankt, dat is gelukt.')
  await shot('mail-antwoord')
  await button('Sluiten').click()
  if (!(await button('Allen beantwoorden').count())) await page.getByRole('button', { name: /Bevestig je adres/ }).first().click()
  await button('Allen beantwoorden').click()
  assert.equal(await page.getByLabel('Bericht', { exact: true }).inputValue(), 'Bedankt, dat is gelukt.')
  await button('Verstuur').click()
  await page.getByText('Verstuurd', { exact: true }).waitFor()
  const [, sent] = calls.pop()
  assert.deepEqual([sent.uid, sent.to, sent.cc, sent.subject], [2, 'info@voorbeeld.be', 'noor@voorbeeld.be', 'Re: Vraag'])
  assert.match(sent.text, /^Bedankt, dat is gelukt\.\n\nOp .* schreef Dienst:\n> Klik hier: /)

  // Doorsturen: met de bijlagen van toen en een nieuwe erbij
  if (!(await button('Meer').count())) await page.locator('.messages').getByRole('button', { name: /Bevestig je adres/ }).click()
  await button('Meer').click()
  await button('Doorsturen').click()
  await page.getByRole('textbox', { name: 'Aan' }).fill('jan@voorbeeld.be')
  await page.getByLabel('Bijlagen kiezen').setInputFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('beeld') })
  await page.getByText('foto.jpg').waitFor()
  await shot('mail-doorsturen')
  await Promise.all([page.waitForResponse('**/api/sendMessage'), button('Verstuur').click()])
  await page.getByRole('heading', { name: 'Doorsturen' }).waitFor({ state: 'detached' })
  const [, passed] = calls.pop()
  assert.deepEqual([passed.uid, passed.subject, passed.forward], [undefined, 'Fwd: Vraag', { uid: 2, parts: ['2'] }])
  assert.deepEqual(passed.files, [{ name: 'foto.jpg', type: 'image/jpeg', data: Buffer.from('beeld').toString('base64') }])
  assert.match(passed.text, /^\n\nDoorgestuurd bericht\nVan: Dienst <info@voorbeeld\.be>\n/)

  // Naar de prullenbak en weer terug
  const row = page.locator('.messages').getByRole('button', { name: /Bevestig je adres/ })
  if (!(await button('Verwijderen').count())) await row.click()
  await button('Verwijderen').click()
  await row.waitFor({ state: 'detached' })
  await button('Ongedaan maken').click()
  await row.waitFor()
  assert.deepEqual(calls.splice(0), [['moveMessage', { uid: 2, to: 'trash' }], ['restoreMessage', { uid: 77, from: 'trash' }]])

  // Een afzender altijd bij belangrijk, en een mail naar de spammap
  const more = async name => {
    if (!(await page.locator('dialog[open]').count())) await row.click()
    await page.getByRole('heading', { name: 'Bevestig je adres' }).waitFor()
    await button('Meer').click()
    await button(name).click()
  }
  await more('Afzender altijd belangrijk')
  await page.getByText('Dienst staat voortaan bij belangrijk').waitFor()
  await page.locator('.mail h3', { hasText: 'Belangrijk' }).waitFor({ state: 'attached' })
  await shot('mail-belangrijk')
  await more('Afzender weer automatisch')
  await page.locator('.mail h3', { hasText: 'Belangrijk' }).waitFor({ state: 'detached' })
  await more('Dit is spam')
  await page.getByText('Naar je spammap').waitFor()
  await button('Ongedaan maken').click()
  await row.waitFor()
  assert.deepEqual(calls.splice(0), [['moveMessage', { uid: 2, to: 'junk' }], ['restoreMessage', { uid: 77, from: 'junk' }]])

  // Alles in één keer op gelezen, met het aantal erbij
  await button('Opruimen: veel tegelijk op gelezen').click()
  await page.getByText('2314 mails').waitFor()
  await shot('mail-opruimen')
  await page.getByRole('button', { name: /Ouder dan een maand/ }).click()
  await page.getByText('Alles bijgewerkt').waitFor()
  assert.deepEqual(calls.pop(), ['markAllRead', 30])
}

module.exports = { checkMail, newsletter }
