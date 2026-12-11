// FRAN service worker: keeps the app itself on the phone so it opens without signal.
// List data is cached by the app; Supabase requests are never intercepted here.
const CACHE = 'fran-shell-v2'
const SHELL = ['/', '/manifest.json', '/icon.svg', '/icon-192.png', '/apple-touch-icon.png']

// Cache the app's files up front, including the hashed scripts and styles the
// current page uses, so the very first offline open works.
async function precache() {
  const cache = await caches.open(CACHE)
  await cache.addAll(SHELL)
  const html = await (await cache.match('/')).text()
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1])
  await cache.addAll(assets)
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache())
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

async function networkFirst(request, fallbackUrl) {
  const cache = await caches.open(CACHE)
  try {
    const response = await fetch(request)
    if (response.ok) cache.put(fallbackUrl ?? request, response.clone())
    return response
  } catch {
    return (await cache.match(fallbackUrl ?? request, { ignoreVary: true })) ?? Response.error()
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE)
  const hit = await cache.match(request, { ignoreVary: true })
  if (hit) return hit
  const response = await fetch(request)
  if (response.ok || response.type === 'opaque') cache.put(request, response.clone())
  return response
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE)
  const hit = await cache.match(request, { ignoreVary: true })
  const refresh = fetch(request)
    .then((response) => {
      if (response.ok || response.type === 'opaque') cache.put(request, response.clone())
      return response
    })
    .catch(() => hit ?? Response.error())
  return hit ?? refresh
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)

  if (url.origin === self.location.origin) {
    // Calendar files and other server routes always come from the network.
    if (url.pathname.startsWith('/api/')) return
    if (request.mode === 'navigate') return event.respondWith(networkFirst(request, '/'))
    if (url.pathname.startsWith('/assets/')) return event.respondWith(cacheFirst(request))
    if (SHELL.includes(url.pathname)) return event.respondWith(staleWhileRevalidate(request))
    return
  }

  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(staleWhileRevalidate(request))
  }
})
