const fs = require('node:fs')
const path = require('node:path')

const DEFAULTS = {
  events: [],
  tasks: [],
  subjects: [],
  exams: [],
  cards: [], // vragen om jezelf te testen
  sessions: [], // afgeronde focussessies
  focus: null, // de timer die nu loopt
  prefs: {},
  calendars: [],
  feeds: [
    { id: 'vrt', name: 'VRT NWS', url: 'https://www.vrt.be/vrtnws/nl.rss.articles.xml' },
    { id: 'hln', name: 'HLN', url: 'https://www.hln.be/home/rss.xml' },
    { id: 'demorgen', name: 'De Morgen', url: 'https://www.demorgen.be/in-het-nieuws/rss.xml' }
  ],
  mail: null,
  push: { keys: null, devices: [], last: 0 } // toestellen die meldingen krijgen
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
      // De eerste versie begon met Nederlandse sites. Vervang ze, behalve als de lijst zelf is aangepast.
      if (this.data.feeds.map(f => f.id).join() === 'nos,nu') this.data.feeds = structuredClone(DEFAULTS.feeds)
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
