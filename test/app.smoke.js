// Start de echte app en loopt de belangrijkste handelingen na.
// Nodig: npm install --no-save playwright-core
// Met SMOKE_APP=/pad/naar/app test je de verpakte app.
const assert = require('node:assert/strict')
const path = require('node:path')
const { setup, meet, fill, focusOn, planDay, speakEnglish, checkSaved } = require('./scenario')
const load = name => { try { return require(name) } catch { return null } }
const { _electron } = load('playwright-core') || require('playwright')

const root = path.join(__dirname, '..')

async function main() {
  const { folder, base, cleanup } = await setup()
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

  let { app, page } = await start()
  try {
    await meet(page)
    await fill(page, base)
    await focusOn(page)
    await planDay(page)
    await speakEnglish(page)
    await app.close()
    ;({ app, page } = await start())
    await checkSaved(page)
    assert.equal(await page.evaluate(() => typeof window.require), 'undefined')
    console.log('De app werkt: starten, afspraken, agenda, nieuws, bewaren en back-up zijn gecontroleerd.')
  } finally {
    await app.close().catch(() => {})
    cleanup()
  }
}

main().catch(error => {
  console.error(error)
  process.exit(1)
})
