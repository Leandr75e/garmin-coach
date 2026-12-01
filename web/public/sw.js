// Garde les fichiers de l'app en mémoire pour qu'elle s'ouvre même sans réseau.
// Les données (Supabase) ne passent pas par ici : l'app garde elle-même les dernières connues.
const CACHE = 'garmin-coach-v2'

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/', '/manifest.webmanifest'])))
  self.skipWaiting()
})
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n !== CACHE).map((n) => caches.delete(n)))))
  self.clients.claim()
})
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return
  // Réseau d'abord (pour avoir la dernière version), sinon la copie en mémoire
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        const copie = r.clone()
        caches.open(CACHE).then((c) => c.put(e.request, copie))
        return r
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('/')))
  )
})
