// Widgets op Home toevoegen, aanpassen, verslepen en verwijderen.
const assert = require('node:assert/strict')
const path = require('node:path')

const HOUR = 3600 * 1000
const from = new Date().setMinutes(0, 0, 0)
const weather = {
  temp: 7, feels: 4, wind: 16, code: 3, night: false,
  hours: Array.from({ length: 24 }, (_, i) => ({ time: from + i * HOUR, temp: 7, code: 61, rain: 40, night: false })),
  days: Array.from({ length: 7 }, (_, i) => ({ time: from + i * 24 * HOUR, max: 9, min: 3, code: 0, rain: 10 }))
}
const ids = page => page.locator('.widget').evaluateAll(list => list.map(e => e.dataset.widget))
const button = (page, name) => page.getByRole('button', { name, exact: true })
const middle = async (page, id) => {
  const box = await page.locator(`[data-widget="${id}"]`).boundingBox()
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}
const path12 = (a, b) => Array.from({ length: 12 }, (_, i) => ({ x: a.x + ((b.x - a.x) * (i + 1)) / 12, y: a.y + ((b.y - a.y) * (i + 1)) / 12 }))

async function fakeServices(page) {
  const smc = { address: '100.101.102.103', chances: [{ ticker: 'NVDA', short: false, change: 1.5 }], totals: [] }
  await page.route('**/api/smc', route => route.fulfill({ json: { ok: true, data: smc } }))
  await page.route('**/api/findPlace', route => route.fulfill({ json: { ok: true, data: [{ place: 'Gent', region: 'België', lat: 51.05, lon: 3.72 }] } }))
  await page.route('**/api/weather', route => route.fulfill({ json: { ok: true, data: weather } }))
}

async function checkWidgets(phone, desk) {
  const shot = name => process.env.SMOKE_SHOTS && phone.screenshot({ path: path.join(process.env.SMOKE_SHOTS, `widgets-${name}.png`) })
  await fakeServices(phone)
  const before = await ids(desk)

  // Een plaats kiezen voor het weer, en een link en een notitie toevoegen
  await button(phone, 'Home aanpassen').click()
  await phone.locator('[data-widget=weather] .cover').click()
  await phone.getByLabel('Plaats').fill('Gent')
  await button(phone, 'Zoeken').click()
  await phone.getByRole('button', { name: /België/ }).click()
  await button(phone, 'Opslaan').click()
  await phone.locator('[data-widget=weather]').getByText('7°').first().waitFor()
  await button(phone, 'Widget toevoegen').click()
  await phone.getByRole('button', { name: /^Link/ }).click()
  await phone.getByLabel('Naam').fill('Mijn site')
  await phone.getByLabel('Webadres').fill('javascript:alert(1)')
  await button(phone, 'Opslaan').click()
  await phone.getByText('Dit is geen geldig webadres.').waitFor()
  await phone.getByLabel('Webadres').fill('voorbeeld.be/start')
  await button(phone, 'Opslaan').click()
  await button(phone, 'Widget toevoegen').click()
  await phone.getByRole('button', { name: /^Notitie/ }).click()
  await phone.getByRole('textbox', { name: 'Notitie' }).fill('Sleutels ophalen')
  await button(phone, 'Breed').click()
  await button(phone, 'Opslaan').click()
  assert.equal(await phone.locator('.widget[data-kind=note]').getAttribute('data-size'), 'm')

  await button(phone, 'Widget toevoegen').click()
  await phone.getByRole('button', { name: /^SMC Terminal/ }).click()
  await phone.getByLabel('Webadres').fill('smc.voorbeeld.be')
  await button(phone, 'Opslaan').click()
  await phone.locator('.widget[data-kind=smc]').getByText('NVDA').waitFor()
  await button(phone, 'SMC Terminal aanpassen').click()
  await phone.getByText(/koppel .* het adres 100\.101\.102\.103/).waitFor()
  await button(phone, 'Sluiten').click()

  // Verwijderen en ongedaan maken
  await button(phone, 'Nieuws verwijderen').click()
  await phone.locator('[data-widget=news]').waitFor({ state: 'detached' })
  await button(phone, 'Ongedaan maken').click()
  await phone.locator('[data-widget=news]').waitFor()
  await button(phone, 'Klaar').click()

  // Lang drukken start het bewerken, en de vinger sleept de widget mee
  await phone.evaluate(() => document.getElementById('root').scrollBy(0, document.querySelector('[data-widget=tasks]').getBoundingClientRect().top - 150))
  await phone.waitForTimeout(400)
  const touch = await phone.context().newCDPSession(phone)
  const send = (type, points) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: points })
  const mail = await middle(phone, 'mail')
  await send('touchStart', [mail])
  await phone.waitForTimeout(600)
  await phone.locator('.editing').waitFor()
  const goal = await middle(phone, 'tasks')
  for (const point of path12(mail, goal)) {
    await send('touchMove', [point])
    await phone.waitForTimeout(30)
  }
  await phone.waitForTimeout(350)
  await send('touchMove', [{ x: goal.x + 1, y: goal.y }])
  await shot('slepen')
  await send('touchEnd', [])
  assert.deepEqual((await ids(phone)).slice(0, 3), ['agenda', 'mail', 'tasks'])
  await button(phone, 'Klaar').click()

  // Alles is bewaard, en de link opent apart
  await phone.waitForTimeout(400)
  await phone.reload()
  await phone.locator('.widget[data-kind=note]').getByText('Sleutels ophalen').waitFor()
  assert.deepEqual((await ids(phone)).slice(0, 3), ['agenda', 'mail', 'tasks'])
  assert.equal(await phone.getByRole('link', { name: /Mijn site/ }).getAttribute('href'), 'https://voorbeeld.be/start')
  await phone.locator('[data-widget=weather] h2 button').click()
  await phone.getByText(/wind 16 km/).waitFor()
  await shot('weer')

  // Het grote scherm houdt zijn eigen indeling, en de muis sleept meteen in de bewerkstand
  await desk.reload()
  await desk.locator('.widget').first().waitFor()
  assert.deepEqual(await ids(desk), before)
  await button(desk, 'Home aanpassen').click()
  await desk.waitForTimeout(600) // de pagina schuift eerst naar boven
  const [a, b] = [await middle(desk, 'agenda'), await middle(desk, 'tasks')]
  await desk.mouse.move(a.x, a.y)
  await desk.mouse.down()
  for (const point of path12(a, b)) {
    await desk.mouse.move(point.x, point.y)
    await desk.waitForTimeout(30)
  }
  await desk.waitForTimeout(350)
  await desk.mouse.move(b.x + 1, b.y)
  await desk.mouse.up()
  assert.equal((await ids(desk))[0], 'agenda')
  assert.equal(await desk.locator('dialog[open]').count(), 0)
}

module.exports = { checkWidgets }
