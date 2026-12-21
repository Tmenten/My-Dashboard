const fs = require('node:fs')
const path = require('node:path')

const DEFAULTS = {
  events: [],
  calendars: [],
  feeds: [
    { id: 'nos', name: 'NOS', url: 'https://feeds.nos.nl/nosnieuwsalgemeen' },
    { id: 'nu', name: 'NU.nl', url: 'https://www.nu.nl/rss/Algemeen' },
    { id: 'tweakers', name: 'Tweakers', url: 'https://feeds.feedburner.com/tweakers/nieuws' }
  ],
  mail: null
}

// Bewaart alles in één bestand op deze computer.
class Store {
  constructor(folder) {
    fs.mkdirSync(folder, { recursive: true })
    this.file = path.join(folder, 'dashboard.json')
    this.data = structuredClone(DEFAULTS)
    if (!fs.existsSync(this.file)) return
    try {
      Object.assign(this.data, JSON.parse(fs.readFileSync(this.file, 'utf8')))
    } catch {
      // Beschadigd bestand: apart zetten in plaats van overschrijven.
      fs.renameSync(this.file, `${this.file}.beschadigd-${Date.now()}`)
    }
  }

  update(changes) {
    const next = { ...this.data, ...changes }
    const tmp = `${this.file}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(next, null, 2), { mode: 0o600 })
    fs.renameSync(tmp, this.file)
    this.data = next
  }
}

module.exports = { Store }
