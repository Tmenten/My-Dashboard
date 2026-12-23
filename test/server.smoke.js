// Start de serverversie en loopt hem na in een browser, op computer- en telefoonformaat.
// Nodig: npm install --no-save playwright-core, en Chrome. Met SMOKE_URL test je een draaiende server.
const assert = require('node:assert/strict')
const path = require('node:path')
const { spawn } = require('node:child_process')
const { setup, meet, fill, focusOn, planDay, speakEnglish, checkSaved } = require('./scenario')
const { checkMail } = require('./mail-scenario')
const { checkOffline } = require('./offline-scenario')
const { checkWidgets } = require('./widget-scenario')
const load = name => { try { return require(name) } catch { return null } }
const core = load('playwright-core')
const { chromium } = core || require('playwright')

const owner = process.env.DASHBOARD_OWNER || 'thijs@voorbeeld.be'

async function swipe(page, row, distance) {
  const { x, y, width, height } = await row.boundingBox()
  const client = await page.context().newCDPSession(page)
  const touch = (type, dx) => client.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + width / 2 + dx, y: y + height / 2 }] })
  await touch('touchStart', 0)
  for (let i = 1; i <= 8; i++) await touch('touchMove', (distance * i) / 8)
  await touch('touchEnd')
}

async function main() {
  const { folder, base, cleanup } = await setup()
  const url = process.env.SMOKE_URL || 'http://127.0.0.1:3111/'
  const start = async () => {
    if (process.env.SMOKE_URL) return null
    const child = spawn(process.execPath, [path.join(__dirname, '../build-server/server.js')], {
      env: { ...process.env, DASHBOARD_DATA_DIR: folder, DASHBOARD_OWNER: owner, PORT: '3111' },
      stdio: ['ignore', 'pipe', 'inherit']
    })
    await new Promise(done => child.stdout.once('data', done))
    return child
  }
  const stop = child => child && new Promise(done => { child.once('exit', done); child.kill() })

  let child = await start()
  const browser = await chromium.launch(core ? { channel: 'chrome' } : {})
  try {
    const open = async options => {
      const context = await browser.newContext({ ...options, extraHTTPHeaders: { 'Tailscale-User-Login': owner } })
      const page = await context.newPage()
      page.setDefaultTimeout(15000)
      page.on('pageerror', error => { throw error })
      await page.goto(url)
      return page
    }
    assert.equal((await fetch(url)).status, 403)
    // Elk icoon waar de pagina en het manifest naar wijzen, komt ook echt van de server.
    const get = file => fetch(new URL(file, url), { headers: { 'Tailscale-User-Login': owner } })
    const icons = (await (await get('/')).text()).match(/icon-\w+\.png/g)
    for (const { src } of (await (await get('/manifest.webmanifest')).json()).icons) icons.push(src)
    assert.ok(icons.length >= 3)
    for (const icon of icons) assert.equal((await get(icon)).headers.get('content-type'), 'image/png', icon)

    const first = await open()
    await meet(first)
    await fill(first, base, 'web-')
    await focusOn(first, 'web-')
    await planDay(first, 'web-')
    await speakEnglish(first)
    await stop(child)
    child = await start()
    const phone = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
    if (process.env.SMOKE_SHOTS) await phone.screenshot({ path: path.join(process.env.SMOKE_SHOTS, 'web-telefoon.png'), fullPage: true })
    // Home begint met de dag van nu en toont elk onderdeel; een widget brengt je naar het onderdeel zelf.
    await phone.locator('.now-card').getByRole('heading').waitFor()
    for (const name of ['Agenda', 'Taken', 'E-mail', 'Nieuws']) await phone.locator('.widget h2', { hasText: name }).waitFor()
    await phone.locator('.widget').getByText('Testbericht 1').waitFor()
    const [width, page, inside] = await phone.evaluate(() => {
      const root = document.getElementById('root')
      window.scrollTo(0, 300)
      root.scrollTo(0, 300)
      const found = [Math.max(root.scrollWidth, document.documentElement.scrollWidth), window.scrollY, root.scrollTop]
      root.scrollTo(0, 0)
      return found
    })
    // De pagina zelf blijft staan: op een iPhone zou de inhoud anders achter de klok doorschuiven.
    assert.equal(page, 0)
    assert.equal(inside, 300)
    await phone.locator('.app:not([data-scrolled])').waitFor()
    assert.ok(width <= 390, `te breed voor een telefoon: ${width}`)
    const home = await phone.locator('.tabbar .home').boundingBox()
    assert.ok(Math.abs(home.x + home.width / 2 - 195) < 2, 'Home staat niet in het midden')
    await phone.locator('.widget h2', { hasText: 'Agenda' }).getByRole('button').click()
    await checkSaved(phone)

    await phone.getByRole('button', { name: 'Instellingen' }).click()
    await phone.getByRole('button', { name: 'Back-up', exact: true }).click()
    const download = phone.waitForEvent('download')
    await phone.getByRole('button', { name: 'Back-up opslaan' }).click()
    assert.match((await download).suggestedFilename(), /^mijn-dashboard-.*\.json$/)

    // Vegen: een taak naar rechts is klaar
    await phone.getByRole('button', { name: 'Terug', exact: true }).click()
    await phone.getByRole('button', { name: 'Sluiten' }).click()
    await phone.locator('.tabbar').getByRole('button', { name: 'Taken' }).click()
    await phone.getByLabel('Snel toevoegen').fill('Boek terugbrengen vandaag')
    await phone.keyboard.press('Enter')
    const row = phone.locator('.task', { hasText: 'Boek terugbrengen' })
    await row.waitFor()
    await phone.locator('.quick-summary').waitFor({ state: 'detached' }) // daarna verschuift de lijst niet meer
    await swipe(phone, row, 130)
    await phone.getByText('Taak klaar', { exact: true }).waitFor()
    await phone.locator('summary').click()
    await phone.locator('.task.done', { hasText: 'Boek terugbrengen' }).waitFor()

    // Op een groot scherm opent de balk elk onderdeel als volledige pagina.
    const desk = await open({ viewport: { width: 1280, height: 820 } })
    const goTo = name => desk.locator('.topnav').getByRole('button', { name }).click()
    const calendar = desk.locator('.calendar')
    await goTo('Agenda')
    await calendar.locator('.cell.today').getByRole('button', { name: /Uit back-up/ }).waitFor()
    await calendar.getByRole('button', { name: 'Week', exact: true }).click()
    await calendar.locator('.week-column').nth(6).getByRole('button', { name: /om 10:00/ }).click()
    assert.equal(await desk.getByLabel('Van').inputValue(), '10:00')
    await desk.getByLabel('Wat').fill('Brunch')
    await desk.getByRole('button', { name: 'Opslaan' }).click()
    await calendar.locator('.week-column').nth(6).locator('.block', { hasText: 'Brunch' }).waitFor()
    // Een afspraak verslepen, en weer terug
    const moved = calendar.locator('.week-column').nth(5).locator('.block', { hasText: 'Brunch' })
    // Afhankelijk van het uur staat het blok onderaan, half buiten beeld: scrol er eerst heen, zoals een mens.
    await calendar.locator('.block', { hasText: 'Brunch' }).evaluate(e => e.scrollIntoView({ block: 'center' }))
    const [block, saturday] = [await calendar.locator('.block', { hasText: 'Brunch' }).boundingBox(), await calendar.locator('.week-column').nth(5).boundingBox()]
    await desk.mouse.move(block.x + 20, block.y + 10)
    await desk.mouse.down()
    for (const down of [0, 20, 40, 41, 42]) await desk.mouse.move(saturday.x + 30, block.y + 10 + down)
    await desk.mouse.up()
    await moved.waitFor()
    await desk.getByRole('button', { name: 'Ongedaan maken' }).click()
    await moved.waitFor({ state: 'detached' })
    await goTo('Taken')
    await desk.locator('.page .task-lists summary').click()
    await desk.locator('.page .task-lists').getByText('Melk kopen').waitFor()
    await goTo('Nieuws')
    await desk.locator('.page').getByRole('button', { name: 'Nieuwssite toevoegen' }).waitFor() // de back-up had geen nieuws
    await goTo('Home')

    // Laadscherm op een toestel dat nog niets onthield: staat er meteen in de gekozen kleuren, en verdwijnt zodra de instellingen er zijn.
    let release
    await desk.route('**/api/settings', async route => {
      await new Promise(done => (release = done))
      await route.continue()
    })
    await desk.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('laatst:')).forEach(key => localStorage.removeItem(key)))
    await desk.reload()
    await desk.locator('html[data-theme=dark][data-accent=green] #splash svg').waitFor()
    assert.equal(await desk.locator('#splash:not(.done)').count(), 1)
    release()
    await desk.locator('#splash').waitFor({ state: 'detached' })
    await desk.unroute('**/api/settings')
    await desk.locator('.widget').first().waitFor()

    await checkWidgets(await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), desk)

    const shot = prefix => name =>
      process.env.SMOKE_SHOTS && mailPages[prefix].screenshot({ path: path.join(process.env.SMOKE_SHOTS, `${prefix}-${name}.png`) })
    const mailPages = {
      telefoon: await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }),
      computer: await open({ viewport: { width: 1280, height: 820 } })
    }
    await Promise.all(Object.entries(mailPages).map(([name, page]) => checkMail(page, shot(name))))
    await checkOffline(browser, url, owner)
    console.log('De serverversie werkt: toegang, afspraken, agenda, nieuws, e-mail, widgets, zoeken, bewaren, back-up, telefoonformaat en openen zonder verbinding.')
  } finally {
    await browser.close()
    await stop(child)
    cleanup()
  }
}

main().catch(error => {
  console.error(error)
  process.exit(1)
})
