// Start de echte app en loopt de belangrijkste handelingen na.
// Nodig: npm install --no-save playwright-core
// Met SMOKE_APP=/pad/naar/app test je de verpakte app.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')
const load = name => { try { return require(name) } catch { return null } }
const { _electron } = load('playwright-core') || require('playwright')

const root = path.join(__dirname, '..')
const shots = process.env.SMOKE_SHOTS
const pad = n => String(n).padStart(2, '0')
const today = new Date()
const stamp = `${today.getFullYear()}${pad(today.getMonth() + 1)}${pad(today.getDate())}`

const pages = {
  '/feed.xml': `<rss><channel><title>Testkrant</title>${[1, 2, 3]
    .map(n => `<item><title>Testbericht ${n}</title><link>https://voorbeeld.nl/${n}</link><description>Korte uitleg bij dit bericht.</description><pubDate>${today.toUTCString()}</pubDate></item>`)
    .join('')}</channel></rss>`,
  '/agenda.ics': `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nX-WR-CALNAME:Testagenda\r\nBEGIN:VEVENT\r\nUID:1\r\nSUMMARY:Verjaardag Noor\r\nDTSTART;VALUE=DATE:${stamp}\r\nEND:VEVENT\r\nEND:VCALENDAR`
}

async function main() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-smoke-'))
  const server = http.createServer((req, res) => {
    res.statusCode = pages[req.url] ? 200 : 404
    res.end(pages[req.url])
  })
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  const base = `http://127.0.0.1:${server.address().port}`
  fs.writeFileSync(path.join(folder, 'dashboard.json'), JSON.stringify({ feeds: [], events: [], calendars: [], mail: null }))

  const start = async () => {
    const app = await _electron.launch({
      executablePath: process.env.SMOKE_APP || require('electron'),
      args: [...(process.env.SMOKE_APP ? [] : [root]), ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
      env: { ...process.env, DASHBOARD_DATA_DIR: folder }
    })
    const page = await app.firstWindow()
    page.setDefaultTimeout(15000)
    page.on('pageerror', error => { throw error })
    return { app, page }
  }
  const shot = async (page, name) => shots && page.screenshot({ path: path.join(shots, `${name}.png`) })

  let { app, page } = await start()
  try {
    await page.getByRole('heading', { name: /Vandaag/ }).waitFor()
    await page.getByText('Geen afspraken op deze dag.').waitFor()
    await shot(page, '1-leeg')

    // Afspraak toevoegen
    await page.getByRole('button', { name: 'Afspraak toevoegen' }).click()
    await page.getByLabel('Wat').fill('Tandarts')
    await page.getByLabel('Van').fill('00:00')
    await page.getByLabel('Tot').fill('00:15')
    await shot(page, '2-afspraak')
    await page.getByRole('button', { name: 'Opslaan' }).click()
    await page.getByRole('button', { name: /Tandarts/ }).waitFor()

    // Agenda en nieuws koppelen, en een fout adres
    await page.getByRole('button', { name: 'Instellingen' }).click()
    const add = async (label, url, shown) => {
      const form = page.locator('form', { has: page.getByLabel(label) })
      await form.getByLabel(label).fill(url)
      await form.getByRole('button', { name: 'Toevoegen' }).click()
      await page.getByText(shown).first().waitFor()
    }
    await add('Adres van je agenda', `${base}/feed.xml`, 'Op dit adres staat geen agenda.')
    await add('Adres van je agenda', `${base}/agenda.ics`, 'Testagenda')
    await add('Adres van een nieuwssite', `${base}/feed.xml`, 'Testkrant')
    await shot(page, '3-instellingen')
    await page.getByRole('button', { name: 'Sluiten' }).click()
    await page.getByText('Verjaardag Noor').waitFor()
    await page.getByRole('heading', { name: 'Testbericht 1' }).waitFor()
    await shot(page, '4-gevuld')

    // Alles blijft bewaard na opnieuw openen
    await app.close()
    ;({ app, page } = await start())
    await page.getByText('Verjaardag Noor').waitFor()
    await page.getByRole('button', { name: /Tandarts/ }).click()
    await page.getByRole('button', { name: 'Verwijderen' }).click()
    await page.getByRole('button', { name: /Tandarts/ }).waitFor({ state: 'detached' })

    assert.equal(await page.evaluate(() => typeof window.require), 'undefined')
    console.log('De app werkt: starten, afspraken, agenda, nieuws en bewaren zijn gecontroleerd.')
  } finally {
    await app.close().catch(() => {})
    server.close()
    fs.rmSync(folder, { recursive: true, force: true })
  }
}

main().catch(error => {
  console.error(error)
  process.exit(1)
})
