// Keep a matching HTML and chunk set until the last old tab closes.
const scope = self.registration.scope
const prefix = 'tabilog:' + scope + ':'
const name = prefix + version
const assets = new Set(files.map(path => new URL(path, scope).href))
self.addEventListener('install', event => {
  event.waitUntil(caches.open(name).then(cache =>
    cache.addAll([...assets].map(url => new Request(url, { cache: 'reload' })))))
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== name) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  url.hash = ""
  if (event.request.mode === 'navigate') url.search = ''
  const key = url.href === scope ? scope + 'index.html' : url.href
  if (!assets.has(key)) return
  event.respondWith(caches.open(name).then(async cache => (await cache.match(key)) || fetch(event.request)))
})
