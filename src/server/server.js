const dns = require('node:dns')
const os = require('node:os')
const path = require('node:path')
const { Store } = require('../core/store')
const { createNotifier } = require('../core/notices')
const { createService } = require('../core/service')
const { pushSender } = require('./push')
const { fileSecrets } = require('./secrets')
const { createServer } = require('./app')

const folder = process.env.DASHBOARD_DATA_DIR || path.join(os.homedir(), '.mijn-dashboard')
const port = Number(process.env.PORT || 3000)
const owner = process.env.DASHBOARD_OWNER
// Alleen om op je eigen computer te proberen, zonder Tailscale.
const local = process.argv.includes('--local')

if (!owner && !local) {
  console.error('Stel DASHBOARD_OWNER in op je Tailscale-login, of start met --local om te proberen.')
  process.exit(1)
}

// Zo ziet SMC Terminal altijd het 100.x-adres dat je daar koppelt.
dns.setDefaultResultOrder('ipv4first')

const store = new Store(folder)
const notifier = createNotifier({ store, ...pushSender(store) })
const service = createService({ store, fetchImpl: fetch, secrets: fileSecrets(folder), notifier })
notifier.start(service)
const server = createServer({ service, publicDir: path.join(__dirname, 'public'), owner, local })
server.listen(port, '127.0.0.1', () => console.log(`Mijn Dashboard draait op http://127.0.0.1:${port}`))

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0))
    server.closeAllConnections()
  })
}
