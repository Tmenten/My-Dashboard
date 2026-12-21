// Handelingen die in de Mac-app en in de serverversie hetzelfde moeten werken.
const assert = require('node:assert/strict')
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
  const goTo = name => page.locator('.topnav').getByRole('button', { name }).click()
  await page.locator('.widget').first().waitFor()
  await goTo('Agenda')
  await page.getByRole('heading', { name: /Vandaag/ }).waitFor()
  await page.getByText('Geen afspraken op deze dag.').waitFor()
  await shot('1-leeg')

  // Afspraak toevoegen
  const agenda = page.locator('.agenda')
  await agenda.getByRole('button', { name: 'Afspraak toevoegen' }).click()
  await page.getByLabel('Wat').fill('Tandarts')
  await page.getByLabel('Van').fill('00:00')
  await page.getByLabel('Tot').fill('00:15')
  await shot('2-afspraak')
  await page.getByRole('button', { name: 'Opslaan' }).click()
  await agenda.getByRole('button', { name: /Tandarts/ }).waitFor()

  // Agenda en nieuws koppelen, en een fout adres
  await page.getByRole('button', { name: 'Instellingen' }).click()
  const settingsPage = name => page.locator('dialog').getByRole('button', { name, exact: true }).click()
  await settingsPage('Agenda')
  const add = async (label, url, shown) => {
    const form = page.locator('form', { has: page.getByLabel(label) })
    await form.getByLabel(label).fill(url)
    await form.getByRole('button', { name: 'Toevoegen' }).click()
    await page.getByText(shown).first().waitFor()
  }
  await add('Adres van je agenda', `${base}/feed.xml`, 'Op dit adres staat geen agenda.')
  await add('Adres van je agenda', `${base}/agenda.ics`, 'Testagenda')
  await page.getByRole('button', { name: 'Terug', exact: true }).click()
  await settingsPage('Nieuws')
  await add('Adres van een nieuwssite', `${base}/feed.xml`, 'Testkrant')
  await page.getByRole('button', { name: 'Terug', exact: true }).click()
  await settingsPage('Uiterlijk')
  await page.getByLabel('Licht of donker').selectOption({ label: 'Donker' })
  await page.locator('html[data-theme=dark]').waitFor()
  await page.getByRole('radio', { name: 'Groen' }).click()
  await page.locator('html[data-accent=green]').waitFor()
  await shot('3-instellingen')
  await page.getByRole('button', { name: 'Terug', exact: true }).click()
  await page.getByRole('button', { name: 'Sluiten' }).click()
  await agenda.getByText('Verjaardag Noor').waitFor()
  await goTo('Nieuws')
  await page.getByRole('heading', { name: 'Testbericht 1' }).waitFor()
  await goTo('Agenda')

  // Snel toevoegen: met een tijd een afspraak, zonder een taak
  const quick = agenda.getByLabel('Snel toevoegen')
  await quick.fill('kapper vandaag 23u')
  await page.getByText('Afspraak vandaag, 23:00 tot 23:59').waitFor()
  await quick.press('Enter')
  await agenda.getByRole('button', { name: /Kapper/ }).waitFor()
  await quick.fill('melk kopen')
  await quick.press('Enter')
  await goTo('Taken')
  await page.getByRole('checkbox', { name: 'Melk kopen klaar' }).click()
  await page.locator('.task.done').waitFor({ state: 'attached' })

  // Een taak die terugkomt, met een stap: afvinken zet de volgende keer klaar, en ongedaan maken haalt hem weg
  const todo = page.locator('.todo')
  await todo.getByLabel('Snel toevoegen').fill('planten elke dag')
  await todo.getByText('Taak elke dag vanaf vandaag').waitFor()
  await todo.getByLabel('Snel toevoegen').press('Enter')
  const plants = todo.locator('.task:not(.done)', { hasText: 'Planten' })
  await plants.locator('.task-text').click()
  assert.equal(await page.getByLabel('Herhalen').inputValue(), 'day')
  await page.getByLabel('Stap toevoegen').fill('Varen')
  await page.getByRole('button', { name: 'Opslaan' }).click()
  await plants.getByText('Elke dag · 0 van 1').waitFor()
  await page.getByRole('checkbox', { name: 'Planten klaar' }).click()
  await page.getByText('Taak klaar, volgende keer morgen').waitFor()
  await plants.getByText(/^morgen · Elke dag/).waitFor()
  await page.getByRole('button', { name: 'Ongedaan maken' }).click()
  await plants.getByText(/^morgen/).waitFor({ state: 'detached' })
  assert.equal(await plants.count(), 1)

  // Zoeken vindt taken, afspraken en nieuws; een resultaat opent meteen
  await page.keyboard.press('/')
  const search = page.getByLabel('Zoek in alles')
  await search.fill('noor')
  await page.locator('dialog').getByRole('button', { name: /Verjaardag Noor/ }).waitFor()
  await search.fill('testbericht 2')
  await page.locator('dialog').getByRole('button', { name: /Testbericht 2/ }).waitFor()
  await search.fill('varen')
  await shot('6-zoeken')
  await page.locator('dialog').getByRole('button', { name: /Planten/ }).click()
  await page.getByRole('heading', { name: 'Taak wijzigen' }).waitFor()
  await page.getByRole('button', { name: 'Sluiten' }).click()

  await goTo('Agenda')
  await agenda.getByRole('button', { name: 'Uren' }).click()
  await page.locator('.block', { hasText: 'Kapper' }).waitFor()
  await agenda.getByRole('button', { name: 'Week', exact: true }).click()
  await page.locator('.week-day').nth(6).waitFor()
  await shot('4-week')
  await agenda.getByRole('button', { name: 'Lijst' }).click()
  await page.waitForTimeout(300) // de laatste keuze is dan bewaard
  await shot('5-gevuld')
}

async function checkSaved(page) {
  await page.locator('html[data-theme=dark][data-accent=green]').waitFor()
  const goTo = name => page.locator(':is(.tabbar, .topnav) button', { hasText: name }).click()
  const agenda = page.locator('.agenda')
  await goTo('Taken')
  await page.locator('.task.done').waitFor({ state: 'attached' })
  await goTo('Agenda')
  await agenda.getByText('Verjaardag Noor').waitFor()
  await agenda.getByRole('button', { name: /Tandarts/ }).click()
  await page.getByRole('button', { name: 'Verwijderen' }).click()
  await agenda.getByRole('button', { name: /Tandarts/ }).waitFor({ state: 'detached' })
  await page.getByRole('button', { name: 'Ongedaan maken' }).click()
  await agenda.getByRole('button', { name: /Tandarts/ }).waitFor()

  // Verwijderde afspraak terughalen uit een back-up
  const backup = { type: 'mijn-dashboard', events: [{ id: 'b', title: 'Uit back-up', date: todayKey, start: '', end: '' }], calendars: [], feeds: [] }
  await page.getByRole('button', { name: 'Instellingen' }).click()
  await page.getByRole('button', { name: 'Back-up', exact: true }).click()
  await page.locator('input[type=file]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) })
  await page.getByText('Back-up teruggezet.').waitFor()
  await page.getByRole('button', { name: 'Terug', exact: true }).click()
  await page.getByRole('button', { name: 'Sluiten' }).click()
  await agenda.getByRole('button', { name: /Uit back-up/ }).waitFor()
}

module.exports = { setup, fill, checkSaved }
