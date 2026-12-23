// Bundelt de app naar build/. Alles zit daarna in een paar losse bestanden,
// zodat de verpakte app geen node_modules nodig heeft.
const { createHash } = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const esbuild = require('esbuild')
const pkg = require('../package.json')

const root = path.join(__dirname, '..')
const ICONS = ['icon-180.png', 'icon-512.png', 'icon-app.png', 'icon-tab.png']
const out = path.join(root, 'build')

async function build() {
  fs.rmSync(out, { recursive: true, force: true })
  fs.mkdirSync(out)

  const common = { bundle: true, absWorkingDir: root, logLevel: 'warning' }
  await Promise.all([
    esbuild.build({
      ...common,
      entryPoints: { main: 'src/desktop/main.js', preload: 'src/desktop/preload.js' },
      outdir: out,
      platform: 'node',
      target: 'node22',
      external: ['electron']
    }),
    esbuild.build({
      ...common,
      entryPoints: { renderer: 'src/renderer/index.jsx', look: 'src/renderer/look-start.js' },
      outdir: out,
      platform: 'browser',
      target: 'chrome130',
      jsx: 'automatic',
      minify: true,
      define: { 'process.env.NODE_ENV': '"production"', APP_VERSION: JSON.stringify(pkg.version) }
    })
  ])

  fs.copyFileSync(path.join(root, 'src/renderer/index.html'), path.join(out, 'index.html'))
  for (const file of ICONS) {
    fs.copyFileSync(path.join(root, 'assets', file), path.join(out, file))
  }
  fs.writeFileSync(
    path.join(out, 'manifest.webmanifest'),
    JSON.stringify({
      name: pkg.productName,
      short_name: 'Dashboard',
      lang: 'nl',
      start_url: '/',
      display: 'standalone',
      background_color: '#d5e4fa',
      theme_color: '#d5e4fa',
      // Met ronde hoeken in het bestand zelf: een computer neemt dit icoon ongewijzigd over. Een iPhone rondt icon-180 zelf af.
      icons: [{ src: '/icon-app.png', sizes: '512x512', type: 'image/png', purpose: 'any' }],
      // Lang drukken op het icoon, waar het toestel dat kent.
      shortcuts: [['Plan je dag', 'plan'], ['Focus', 'focus'], ['Taken', 'tasks'], ['Agenda', 'agenda']].map(([name, page]) => ({ name, url: `/#${page}` }))
    })
  )
  // Een andere inhoud geeft een ander nummer, zodat browsers een nieuwe versie zelf ophalen.
  const hash = createHash('sha256')
  for (const file of ['index.html', 'renderer.js', 'renderer.css', 'look.js', 'manifest.webmanifest', ...ICONS]) {
    hash.update(fs.readFileSync(path.join(out, file)))
  }
  const worker = fs.readFileSync(path.join(root, 'src/renderer/sw.js'), 'utf8')
  fs.writeFileSync(path.join(out, 'sw.js'), worker.replace('VERSIE', hash.digest('hex').slice(0, 16)))
  const { name, productName, version, description, author, license } = pkg
  fs.writeFileSync(
    path.join(out, 'package.json'),
    JSON.stringify({ name, productName, version, description, author, license, main: 'main.js' }, null, 2)
  )
}

// De serverversie: één bestand plus dezelfde vensterbestanden, in build-server/.
async function buildServer() {
  await build()
  const server = path.join(root, 'build-server')
  fs.rmSync(server, { recursive: true, force: true })
  await esbuild.build({
    bundle: true,
    absWorkingDir: root,
    logLevel: 'warning',
    entryPoints: ['src/server/server.js'],
    outdir: server,
    platform: 'node',
    target: 'node22'
  })
  fs.mkdirSync(path.join(server, 'public'))
  for (const file of fs.readdirSync(out)) {
    if (!['main.js', 'preload.js', 'package.json'].includes(file)) {
      fs.copyFileSync(path.join(out, file), path.join(server, 'public', file))
    }
  }
}

module.exports = { build }

if (require.main === module) {
  const task = process.argv.includes('--server') ? buildServer : build
  task().catch(() => process.exit(1))
}
