const fs = require('node:fs')
const http = require('node:http')
const path = require('node:path')
const { answer } = require('../core/service')

const MAX_BODY = 18 * 1024 * 1024 // een mail met bijlagen
const FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/renderer.js': ['renderer.js', 'text/javascript; charset=utf-8'],
  '/look.js': ['look.js', 'text/javascript; charset=utf-8'],
  '/sw.js': ['sw.js', 'text/javascript; charset=utf-8'],
  '/renderer.css': ['renderer.css', 'text/css; charset=utf-8'],
  '/manifest.webmanifest': ['manifest.webmanifest', 'application/manifest+json'],
  '/icon-180.png': ['icon-180.png', 'image/png'],
  '/icon-512.png': ['icon-512.png', 'image/png'],
  '/icon-app.png': ['icon-app.png', 'image/png'],
  '/icon-tab.png': ['icon-tab.png', 'image/png']
}

async function readJson(request) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > MAX_BODY) throw new Error('te groot')
    chunks.push(chunk)
  }
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : undefined
}

// De server luistert alleen op de computer zelf. Tailscale Serve zet hem door en
// vermeldt wie er belt. Zonder die vermelding (bijvoorbeeld via het open internet)
// of met een andere gebruiker dan de eigenaar komt niemand binnen.
function createServer({ service, publicDir, owner, local }) {
  const allowed = request => {
    // Zo kan een website die doet alsof ze deze computer is, er niet bij.
    if (local) return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(request.headers.host || '')
    const login = String(request.headers['tailscale-user-login'] || '').toLowerCase()
    return Boolean(login) && login === String(owner || '').toLowerCase()
  }

  return http.createServer(async (request, response) => {
    const send = (status, type, body) => {
      response.writeHead(status, {
        'Content-Type': type,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy': "frame-ancestors 'none'"
      })
      response.end(body)
    }
    try {
      const { pathname } = new URL(request.url, 'http://localhost')
      if (pathname === '/health') return send(200, 'text/plain', 'ok')
      if (!allowed(request)) {
        return send(403, 'text/plain; charset=utf-8', 'Geen toegang. Open het dashboard via je eigen Tailscale-account.')
      }
      if (request.method === 'GET' && Object.hasOwn(FILES, pathname)) {
        const [file, type] = FILES[pathname]
        return send(200, type, await fs.promises.readFile(path.join(publicDir, file)))
      }
      if (request.method === 'POST' && pathname.startsWith('/api/')) {
        // Andere websites kunnen dit kopje niet meesturen, dus ook niets namens jou doen.
        if (request.headers['x-dashboard'] !== '1') return send(403, 'text/plain', 'Geweigerd')
        let input
        try {
          input = await readJson(request)
        } catch {
          return send(400, 'text/plain', 'Ongeldige gegevens')
        }
        return send(200, 'application/json', JSON.stringify(await answer(service, pathname.slice(5), input)))
      }
      send(404, 'text/plain', 'Niet gevonden')
    } catch (error) {
      console.error(error)
      if (!response.headersSent) send(500, 'text/plain', 'Fout')
    }
  })
}

module.exports = { createServer }
