// Maakt van het dashboard een gewone Mac-app in ~/Applications (Programma's),
// zodat je hem met een dubbelklik opent en Terminal niet meer nodig hebt.
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const { build } = require('./build')

const root = path.join(__dirname, '..')
const appName = require('../package.json').productName
const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'pipe' })

function makeIcon(tmp) {
  const iconset = path.join(tmp, 'icon.iconset')
  fs.mkdirSync(iconset)
  for (const size of [16, 32, 128, 256, 512]) {
    for (const scale of [1, 2]) {
      const px = String(size * scale)
      const file = `icon_${size}x${size}${scale === 2 ? '@2x' : ''}.png`
      run('sips', ['-z', px, px, path.join(root, 'assets/icon.png'), '--out', path.join(iconset, file)])
    }
  }
  const icns = path.join(tmp, 'icon.icns')
  run('iconutil', ['-c', 'icns', iconset, '-o', icns])
  return icns
}

async function main() {
  if (process.platform !== 'darwin') {
    throw new Error('Dit werkt alleen op een Mac. Gebruik op andere computers: npm start')
  }
  console.log('De app wordt gemaakt. Dit duurt ongeveer een minuut.')
  await build()

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mijn-dashboard-'))
  try {
    const { packager } = await import('@electron/packager')
    const [folder] = await packager({
      dir: path.join(root, 'build'),
      out: tmp,
      name: appName,
      platform: 'darwin',
      arch: process.arch,
      electronVersion: require('electron/package.json').version,
      appBundleId: 'nl.tmenten.mijndashboard',
      icon: makeIcon(tmp),
      prune: false,
      quiet: true
    })

    const made = path.join(folder, `${appName}.app`)
    // Een Mac met Apple-chip opent alleen ondertekende apps. "-" is een lokale handtekening.
    run('codesign', ['--force', '--deep', '--sign', '-', made])

    const programs = path.join(os.homedir(), 'Applications')
    const target = path.join(programs, `${appName}.app`)
    fs.mkdirSync(programs, { recursive: true })
    fs.rmSync(target, { recursive: true, force: true })
    run('ditto', [made, target])

    console.log(`\nKlaar. De app staat hier: ${target}`)
    console.log(`Openen: druk op Cmd + spatie, typ "${appName}" en druk op Enter.`)
    if (!process.env.CI) run('open', ['-R', target])
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
}

main().catch(error => {
  console.error(`\nDe app maken is niet gelukt: ${error.message}`)
  if (error.stderr) console.error(String(error.stderr))
  process.exit(1)
})
