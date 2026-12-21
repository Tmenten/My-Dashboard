// Bundelt de app naar build/. Alles zit daarna in een paar losse bestanden,
// zodat de verpakte app geen node_modules nodig heeft.
const fs = require('node:fs')
const path = require('node:path')
const esbuild = require('esbuild')
const pkg = require('../package.json')

const root = path.join(__dirname, '..')
const out = path.join(root, 'build')

async function build() {
  fs.rmSync(out, { recursive: true, force: true })
  fs.mkdirSync(out)

  const common = { bundle: true, absWorkingDir: root, logLevel: 'warning' }
  await Promise.all([
    esbuild.build({
      ...common,
      entryPoints: { main: 'src/main/main.js', preload: 'src/main/preload.js' },
      outdir: out,
      platform: 'node',
      target: 'node22',
      external: ['electron']
    }),
    esbuild.build({
      ...common,
      entryPoints: { renderer: 'src/renderer/index.jsx' },
      outdir: out,
      platform: 'browser',
      target: 'chrome130',
      jsx: 'automatic',
      minify: true,
      define: { 'process.env.NODE_ENV': '"production"' }
    })
  ])

  fs.copyFileSync(path.join(root, 'src/renderer/index.html'), path.join(out, 'index.html'))
  const { name, productName, version, description, author, license } = pkg
  fs.writeFileSync(
    path.join(out, 'package.json'),
    JSON.stringify({ name, productName, version, description, author, license, main: 'main.js' }, null, 2)
  )
}

module.exports = { build }

if (require.main === module) {
  build().catch(() => process.exit(1))
}
