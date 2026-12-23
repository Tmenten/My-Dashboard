// Bewaart het venster zelf op het toestel, zodat het dashboard meteen opent, ook zonder verbinding.
// Je gegevens staan hier niet in: die bewaart remember.js.
const CACHE = 'venster-VERSIE'
const FILES = ['/', '/renderer.js', '/look.js', '/renderer.css', '/manifest.webmanifest', '/icon-180.png', '/icon-512.png', '/icon-tab.png']

self.addEventListener('install', event => {
  // Lukt één bestand niet (geen toegang, geen verbinding), dan blijft de vorige versie staan.
  event.waitUntil(
    caches
      .open(CACHE)
      .then(cache => cache.addAll(FILES.map(file => new Request(file, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches
      .keys()
      .then(names => Promise.all(names.filter(name => name !== CACHE).map(name => caches.delete(name))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', event => {
  const { method, url } = event.request
  const { origin, pathname } = new URL(url)
  if (method !== 'GET' || origin !== self.location.origin || !FILES.includes(pathname)) return
  event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(pathname)) || fetch(event.request)))
})

// Een melding van je dashboard. De server versleutelt hem, dus onderweg leest niemand mee.
self.addEventListener('push', event => {
  const { title, body, tag, page } = event.data.json()
  event.waitUntil(self.registration.showNotification(title, { body, tag, icon: '/icon-512.png', data: page }))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const page = event.notification.data || 'home'
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then(async ([open]) => {
      if (!open) return self.clients.openWindow(`/#${page}`)
      open.postMessage({ go: page })
      return open.focus()
    })
  )
})
