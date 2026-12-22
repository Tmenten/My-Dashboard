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

// De eerste keer: naam, je dingen van vandaag, en dan naar het dashboard.
async function meet(page) {
  const welcome = page.locator('.welcome')
  // De app begint in de taal van het toestel; hier gaan we verder in het Nederlands.
  await page.waitForFunction(() => document.querySelector('.welcome h2')?.textContent === (/^nl/i.test(navigator.language) ? 'Welkom' : 'Welcome'))
  if (await welcome.getByRole('heading', { name: 'Welcome' }).count()) {
    await welcome.getByRole('button', { name: 'Nederlands' }).click()
    await welcome.getByRole('heading', { name: 'Welkom' }).waitFor()
  }
  await welcome.getByLabel('Je naam').fill('Noor')
  await welcome.getByRole('button', { name: 'Volgende' }).click()
  await welcome.getByLabel('Taak 1').fill('Kennismaken')
  await welcome.getByRole('button', { name: 'Volgende' }).click()
  await welcome.getByRole('button', { name: 'Begin met Kennismaken' }).waitFor()
  await welcome.getByRole('button', { name: 'Naar mijn dashboard' }).click()
  await welcome.waitFor({ state: 'detached' })
  await page.reload()
  await page.locator('.now-card, .widget').first().waitFor()
  assert.equal(await welcome.count(), 0)
  // De taak staat bij vandaag. Weg ermee, dan begint de rest met een leeg dashboard.
  await page.locator('.topnav').getByRole('button', { name: 'Taken' }).click()
  await page.locator('.task-text', { hasText: 'Kennismaken' }).click()
  await page.getByRole('button', { name: 'Verwijderen' }).click()
  await page.getByText('Typ hierboven wat je wilt doen.').waitFor()
  await page.locator('.topnav').getByRole('button', { name: 'Home' }).click()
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
  await page.getByRole('button', { name: 'Sluiten', exact: true }).click()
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

  // Sneltoets voor een nieuwe taak. Sluiten met iets getypt vraagt eerst of dat weg mag.
  const box = page.locator('dialog')
  await page.locator('main').focus()
  await page.keyboard.press('n')
  await box.getByLabel('Taak', { exact: true }).fill('Half idee')
  await page.keyboard.press('Escape')
  await box.getByRole('button', { name: 'Verder bewerken' }).click()
  assert.equal(await box.getByLabel('Taak', { exact: true }).inputValue(), 'Half idee')
  await box.getByRole('button', { name: 'Sluiten' }).click()
  await box.getByRole('button', { name: 'Weggooien' }).click()
  await box.waitFor({ state: 'detached' })
  assert.equal(await page.getByText('Half idee').count(), 0)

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
  await page.getByRole('button', { name: 'Sluiten', exact: true }).click()

  await goTo('Agenda')
  await agenda.getByRole('button', { name: 'Uren' }).click()
  await page.locator('.block', { hasText: 'Kapper' }).waitFor()
  await page.locator('.calendar').getByRole('button', { name: 'Week', exact: true }).click()
  await page.locator('.week-column').nth(6).waitFor()
  await shot('4-week')
  await page.locator('.calendar').getByRole('button', { name: 'Maand', exact: true }).click()
  await agenda.getByRole('button', { name: 'Lijst' }).click()
  await page.waitForTimeout(300) // de laatste keuze is dan bewaard
  await shot('5-gevuld')
}

// Vragen maken en jezelf testen: één goed, één fout. De foute komt terug tot je ze kent.
async function quizMe(page, prefix) {
  const dialog = page.locator('dialog')
  const key = async name => {
    await page.keyboard.press('Enter')
    await dialog.getByRole('button', { name }).click()
  }
  await page.getByRole('button', { name: 'Vragen toevoegen' }).first().click()
  await dialog.locator('select').selectOption({ label: 'Biologie' })
  await dialog.locator('textarea').fill('Wat maakt energie? = Mitochondriën\nWaar zit DNA? = In de celkern')
  await dialog.getByRole('button', { name: 'Bewaren' }).click()
  await dialog.getByRole('button', { name: /^Test jezelf/ }).click()
  await key('Nog niet')
  await key('Wist ik')
  await key('Wist ik')
  if (shots) await page.screenshot({ path: path.join(shots, `${prefix}7b-test.png`) })
  await dialog.getByRole('button', { name: 'Klaar' }).click()
  await dialog.waitFor({ state: 'detached' })
}

// Een focussessie, een gedachte parkeren, een vak en een examen met studieplan.
async function focusOn(page, prefix = '') {
  const shot = name => shots && page.screenshot({ path: path.join(shots, `${prefix}${name}.png`) })
  const button = name => page.getByRole('button', { name, exact: true })
  const nav = name => page.locator('.topnav').getByRole('button', { name }).click()
  await nav('Focus')

  await button('Vak of project toevoegen').click()
  await page.locator('dialog').getByLabel('Naam').fill('Biologie')
  await button('Opslaan').click()
  await page.locator('.subject-list').getByText('Biologie').waitFor()

  await button('Examen of deadline toevoegen').click()
  const dialog = page.locator('dialog')
  await dialog.getByLabel('Naam').fill('Examen biologie')
  await dialog.getByLabel('Vak of project').selectOption({ label: 'Biologie' })
  await dialog.getByLabel('Wanneer').fill(new Date(Date.now() + 14 * 86400000).toLocaleDateString('sv'))
  await dialog.getByLabel('Van', { exact: true }).fill('09:00')
  await dialog.getByLabel('Lokaal of plaats').fill('Aula 3')
  await dialog.getByLabel('Onderdelen').fill('Celbouw\nDNA')
  await dialog.getByText('Celbouw: leren').waitFor()
  await dialog.getByText('Celbouw: herhalen').waitFor()
  await shot('7-studieplan')
  await button('Plan bewaren').click()
  await page.locator('.exams').getByText('Examen biologie').waitFor()
  await page.locator('.exams').getByText(/^0\/\d+$/).waitFor()

  // Het examen staat ook als afspraak in de agenda, en opent daar
  await page.keyboard.press('/')
  await dialog.getByLabel('Zoek in alles').fill('examen bio')
  await dialog.getByRole('button', { name: /Examen biologie.*09:00.*Aula 3/ }).click()
  await dialog.getByRole('button', { name: 'Examen en open blokken verwijderen' }).waitFor()
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'detached' })

  await quizMe(page, prefix)

  await page.getByRole('radio', { name: /Celbouw: leren/ }).click()
  await page.getByRole('button', { name: /^Start 50 min/ }).click()
  const screen = page.locator('.focus-screen')
  await screen.getByRole('heading', { name: 'Celbouw: leren' }).waitFor()
  assert.match(await screen.getByRole('timer').innerText(), /^(50:00|49:5\d)$/)
  await screen.getByLabel('Gedachte parkeren').fill('Mama terugbellen')
  await screen.getByLabel('Gedachte parkeren').press('Enter')
  await screen.getByPlaceholder('1 geparkeerd bij je taken').waitFor()
  await screen.getByRole('button', { name: 'Pauzeren' }).click()
  await screen.getByText('Gepauzeerd').waitFor()
  await screen.getByRole('button', { name: '+5 min' }).click()
  await screen.getByText(/^5[45]:/).waitFor()
  await shot('8-focus')
  await screen.getByRole('button', { name: 'Verder' }).click()
  await page.keyboard.press('Escape')
  await screen.waitFor({ state: 'detached' })
  await page.locator('.focus-pill').getByText('Celbouw: leren').waitFor()

  // Tijdens een sessie blijven mail en nieuws stil, en de terugknop van de browser volgt je stappen
  await nav('Nieuws')
  await page.locator('.calm').waitFor()
  await page.goBack()
  await page.locator('.page[data-page=focus]').waitFor()
  await page.locator('.focus-pill').click()
  await screen.getByRole('button', { name: 'Stoppen' }).click()
  await screen.waitFor({ state: 'detached' })
  await page.locator('.focus-pill').waitFor({ state: 'detached' })
  await nav('Nieuws')
  await page.locator('.news').waitFor()
  await nav('Taken')
  await page.locator('.todo').getByText('Mama terugbellen').waitFor()

  // Examen weg, dan ook de open blokken
  await nav('Focus')
  await page.locator('.exams button').click()
  await button('Examen en open blokken verwijderen').click()
  await page.locator('.exams button').waitFor({ state: 'detached' })
  await nav('Taken')
  await page.locator('.todo').getByText('Celbouw: leren').waitFor({ state: 'detached' })
}

// Je dag plannen of afsluiten (naargelang het uur): een taak erbij, als eerste kiezen, en ze staat vooraan.
async function planDay(page, prefix = '') {
  const nav = name => page.locator('.topnav').getByRole('button', { name }).click()
  await nav('Taken')
  await page.locator('.panel-head').getByRole('button', { name: /^(Plan je dag|Dag afsluiten)$/ }).click()
  const dialog = page.locator('dialog')
  const field = dialog.getByLabel('Taak toevoegen')
  await field.fill('Hoofdstuk nalezen')
  await field.press('Enter')
  await dialog.getByRole('button', { name: /^1 ?Hoofdstuk nalezen/, pressed: true }).waitFor()
  if (shots) await page.screenshot({ path: path.join(shots, `${prefix}9-plan.png`) })
  await dialog.getByRole('button', { name: /^(Start je dag|Klaar voor vandaag)$/ }).click()
  await dialog.waitFor({ state: 'detached' })
  await page.getByText(/Je dag staat klaar|Tot morgen/).waitFor()
  await page.locator('.todo').getByText('Hoofdstuk nalezen').waitFor()
  await page.getByRole('button', { name: 'Ongedaan maken' }).click()
  await page.locator('.todo').getByText('Hoofdstuk nalezen').waitFor({ state: 'detached' })
}

// Een andere taal: alles verandert mee, ook meldingen van de server en wat je mag typen.
async function speakEnglish(page) {
  const button = name => page.getByRole('button', { name, exact: true })
  await button('Instellingen').click()
  await button('Uiterlijk').click()
  await page.getByLabel('Taal').selectOption({ label: 'English' })
  await page.locator('html[lang=en]').waitFor()
  await page.locator('.topnav').getByRole('button', { name: 'Tasks' }).click()
  const quick = page.locator('.todo').getByLabel('Quick add')
  await quick.fill('water plants every other week')
  await page.getByText(/^Task every two weeks from/).waitFor()
  await quick.fill('')
  await button('Settings').click()
  await page.locator('dialog').getByRole('button', { name: 'News', exact: true }).click()
  const form = page.locator('form', { has: page.getByLabel('Address of a news site') })
  await form.getByRole('textbox').fill('http://127.0.0.1:1/')
  await form.getByRole('button', { name: 'Add' }).click()
  await page.getByText('No connection. Check your internet and try again.').waitFor()
  await button('Back').click()
  await button('Appearance').click()
  await page.getByLabel('Language').selectOption({ label: 'Nederlands' })
  await page.locator('html[lang=nl]').waitFor()
  await page.locator('.topnav').getByRole('button', { name: 'Taken' }).waitFor()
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
  await page.getByRole('button', { name: 'Sluiten', exact: true }).click()
  await agenda.getByRole('button', { name: /Uit back-up/ }).waitFor()
}

module.exports = { setup, meet, fill, focusOn, planDay, speakEnglish, checkSaved }
