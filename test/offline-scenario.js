// Opent het dashboard zonder verbinding, en kijkt of er op het toestel niets blijft staan dat er niet hoort.
const assert = require('node:assert/strict')
const http = require('node:http')
const path = require('node:path')

// Doet wat Tailscale doet: elke aanvraag doorgeven, met de naam van de eigenaar erbij. Ook die voor sw.js,
// waar de testbrowser zelf geen kopjes aan kan toevoegen.
async function likeTailscale(url, owner) {
  const target = new URL(url)
  const proxy = http.createServer((request, response) => {
    const headers = { ...request.headers, 'tailscale-user-login': owner }
    const forward = http.request({ host: target.hostname, port: target.port, path: request.url, method: request.method, headers }, answer => {
      response.writeHead(answer.statusCode, answer.headers)
      answer.pipe(response)
    })
    forward.on('error', () => response.destroy())
    request.pipe(forward)
  })
  await new Promise(done => proxy.listen(0, '127.0.0.1', done))
  return {
    url: `http://127.0.0.1:${proxy.address().port}/`,
    close: () => {
      proxy.close()
      proxy.closeAllConnections()
    }
  }
}

async function checkOffline(browser, url, owner) {
  const tailscale = await likeTailscale(url, owner)
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  page.on('pageerror', error => { throw error })
  await page.goto(tailscale.url)
  const kept = () => page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('laatst:')).map(key => key.split(':')[1]))
  await page.waitForFunction(() => navigator.serviceWorker.controller)
  await page.waitForFunction(() => Object.keys(localStorage).some(key => key.startsWith('laatst:tasks')))
  assert.ok(!(await kept()).some(name => /mail|message/.test(name)), 'e-mail hoort niet op het toestel te blijven')

  // Na een update staat er nog een antwoord van de vorige versie, zonder de nieuwe velden. Daar mag niets op stuklopen.
  await page.waitForFunction(() => Object.keys(localStorage).some(key => key.startsWith('laatst:study')))
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage).filter(k => k.startsWith('laatst:'))) {
      localStorage.setItem(key, JSON.stringify({ at: Date.now(), data: {} }))
    }
  })
  await page.reload()
  await page.locator('.widget').getByText('Verjaardag Noor').waitFor()
  await page.waitForFunction(() => Object.keys(localStorage).filter(k => /^laatst:(tasks|study|agenda)/.test(k)).every(k => 'version' in JSON.parse(localStorage.getItem(k))))

  await page.context().setOffline(true)
  await page.reload()
  await page.getByText(/Geen verbinding\. .*Je ziet je gegevens van/).waitFor()
  await page.locator('.widget').getByText('Verjaardag Noor').waitFor()
  if (process.env.SMOKE_SHOTS) await page.screenshot({ path: path.join(process.env.SMOKE_SHOTS, 'offline.png') })

  // Wat je nu wijzigt, kan niet bewaard worden: dat hoor je, en het scherm doet niet alsof.
  await page.locator('.tabbar button', { hasText: 'Taken' }).click()
  const field = page.locator('.todo').getByLabel('Snel toevoegen')
  await field.fill('Zonder verbinding')
  await field.press('Enter')
  await page.locator('.toast').getByText(/Geen verbinding met je dashboard/).waitFor()
  assert.equal(await page.locator('.task', { hasText: 'Zonder verbinding' }).count(), 0)

  await page.context().setOffline(false)
  await page.locator('.offline').waitFor({ state: 'detached' }) // herstelt zichzelf

  // Geen toegang meer: dan verdwijnt alles van het toestel.
  await page.route('**/api/*', route => route.fulfill({ status: 403, body: 'Geen toegang' }))
  await page.getByRole('button', { name: 'Verversen' }).click()
  await page.waitForFunction(() => !Object.keys(localStorage).some(key => key.startsWith('laatst:')))
  await context.close()
  tailscale.close()
}

module.exports = { checkOffline }
