// Handelingen die in de Mac-app en in de serverversie hetzelfde moeten werken.
const fs = require('node:fs')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')

const shots = process.env.SMOKE_SHOTS
const pad = n => String(n).padStart(2, '0')
const today = new Date()
const todayKey = [today.getFullYear(), pad(today.getMonth() + 1), pad(today.getDate())].join('-')
const stamp = todayKey.replaceAll('-', '')

const pages = {
  '/feed.xml': `<rss><channel><title>Testkrant</title>${[1, 2, 3]
    .map(n => `<item><title>Testbericht ${n}</title><link>https://voorbeeld.nl/${n}</link><description>Korte uitleg bij dit bericht.</description><pubDate>${today.toUTCString()}</pubDate></item>`)
    .join('')}</channel></rss>`,
  '/agenda.ics': `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nX-WR-CALNAME:Testagenda\r\nBEGIN:VEVENT\r\nUID:1\r\nSUMMARY:Verjaardag Noor\r\nDTSTART;VALUE=DATE:${stamp}\r\nEND:VEVENT\r\nEND:VCALENDAR`
}

// Een nepwebsite met een nieuwsfeed en een agenda, en een lege map voor de gegevens.
async function setup() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-smoke-'))
  const server = http.createServer((req, res) => {
    res.statusCode = pages[req.url] ? 200 : 404
    res.end(pages[req.url])
  })
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  fs.writeFileSync(path.join(folder, 'dashboard.json'), JSON.stringify({ feeds: [], events: [], calendars: [], mail: null }))
  return {
    folder,
    base: `http://127.0.0.1:${server.address().port}`,
    cleanup: () => {
      server.close()
      fs.rmSync(folder, { recursive: true, force: true })
    }
  }
}

async function fill(page, base, prefix = '') {
  const shot = name => shots && page.screenshot({ path: path.join(shots, `${prefix}${name}.png`) })
  await page.getByRole('heading', { name: /Vandaag/ }).waitFor()
  await page.getByText('Geen afspraken op deze dag.').waitFor()
  await shot('1-leeg')

  // Afspraak toevoegen
  await page.getByRole('button', { name: 'Afspraak toevoegen' }).click()
  await page.getByLabel('Wat').fill('Tandarts')
  await page.getByLabel('Van').fill('00:00')
  await page.getByLabel('Tot').fill('00:15')
  await shot('2-afspraak')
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
  await shot('3-instellingen')
  await page.getByRole('button', { name: 'Sluiten' }).click()
  await page.getByText('Verjaardag Noor').waitFor()
  await page.getByRole('heading', { name: 'Testbericht 1' }).waitFor()
  await shot('4-gevuld')
}

async function checkSaved(page) {
  await page.getByText('Verjaardag Noor').waitFor()
  await page.getByRole('button', { name: /Tandarts/ }).click()
  await page.getByRole('button', { name: 'Verwijderen' }).click()
  await page.getByRole('button', { name: /Tandarts/ }).waitFor({ state: 'detached' })

  // Verwijderde afspraak terughalen uit een back-up
  const backup = { type: 'mijn-dashboard', events: [{ id: 'b', title: 'Uit back-up', date: todayKey, start: '', end: '' }], calendars: [], feeds: [] }
  await page.getByRole('button', { name: 'Instellingen' }).click()
  await page.locator('input[type=file]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) })
  await page.getByText('Back-up teruggezet.').waitFor()
  await page.getByRole('button', { name: 'Sluiten' }).click()
  await page.getByRole('button', { name: /Uit back-up/ }).waitFor()
}

module.exports = { setup, fill, checkSaved }
