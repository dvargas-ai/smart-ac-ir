// Vite inyecta el nombre de caché y la lista de archivos de cada compilación.
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(appAssets)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith('brisa-app-') && key !== cacheName)
          .map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (request.mode === 'navigate' && url.pathname === appBase) {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(cacheName)
        return await cache.match(appBase + 'index.html') ?? Response.error()
      }),
    )
    return
  }

  const asset = url.pathname
  if (!appAssets.includes(asset)) return

  event.respondWith(
    caches.open(cacheName).then(async (cache) => {
      const response = await cache.match(asset)
      return response ?? fetch(request)
    }),
  )
})

// Avisos: brisa-push manda título y texto ya escritos. Uno por tipo; el nuevo reemplaza al anterior.
self.addEventListener('push', (event) => {
  let alert
  try { alert = event.data.json() } catch { return }
  event.waitUntil(self.clients.matchAll({ type: 'window' }).then((windows) => {
    const visible = windows.filter((client) => client.visibilityState === 'visible')
    if (visible.length) {
      visible.forEach((client) => client.postMessage({ type: 'brisa-alert', id: alert.id }))
      return
    }
    return self.registration.showNotification(alert.title, {
      body: alert.body, lang: 'es', tag: `brisa-${alert.kind}`, timestamp: Date.parse(alert.at),
      icon: appBase + 'icon-192.png', badge: appBase + 'badge-96.png',
      silent: alert.silent, renotify: !alert.silent, requireInteraction: true, data: { id: alert.id },
    })
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const { id } = event.notification.data
  event.waitUntil(self.clients.matchAll({ type: 'window' }).then(async (windows) => {
    if (!windows.length) return self.clients.openWindow(`${appBase}?aviso=${id}`)
    windows[0].postMessage({ type: 'brisa-open-alert', id })
    return windows[0].focus()
  }))
})
