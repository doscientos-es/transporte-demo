// The generated list contains build assets only, never orders, photos or URL parameters.
const cacheKey = 'tramo-static-__VERSION__'
const files = [/* FILES */]
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheKey)
      // Limit concurrent requests on a first mobile connection. A failed install preserves the old worker.
      for (let n = 0; n < files.length; n += 12) {
        await cache.addAll(files.slice(n, n + 12).map((url) => new Request(url, { cache: 'no-cache' })))
      }
    })(),
  )
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith('tramo-static-') && key !== cacheKey) await caches.delete(key)
      await self.clients.claim()
    })(),
  )
})
self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)
  if (
    request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/_vercel/')
  )
    return
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request)
          if (response.ok || response.status < 500) return response
        } catch {
          /* Navigation falls back to the installed application. */
        }
        return (await caches.match('/index.html', { cacheName: cacheKey })) ?? Response.error()
      })(),
    )
  } else if (files.includes(url.pathname)) {
    event.respondWith(
      (async () => {
        const saved = await caches.match(url.pathname, { cacheName: cacheKey })
        return saved ?? fetch(request)
      })(),
    )
  }
})
