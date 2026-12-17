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
