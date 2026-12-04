// Garde les fichiers de l'app en mémoire pour qu'elle s'ouvre même sans réseau.
// Les données (Supabase) ne passent pas par ici : l'app garde elle-même les dernières connues.
const CACHE = 'garmin-coach-v5'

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

// --- Notifications : elles arrivent même quand l'app est fermée
self.addEventListener('push', (e) => {
  let n = { titre: 'Garmin Coach', texte: '', onglet: 'jour', tag: 'garmin-coach', actions: [], jour: null, sigs: {} }
  try { n = { ...n, ...e.data.json() } } catch { /* message vide */ }
  e.waitUntil(self.registration.showNotification(n.titre, {
    body: n.texte, tag: n.tag, icon: '/icone-192.png', badge: '/badge-96.png',
    data: { onglet: n.onglet, jour: n.jour, sigs: n.sigs }, vibrate: [60, 40, 60],
    actions: (n.actions || []).slice(0, 2),        // boutons « ✓ » (Android ; ignorés sur iPhone)
  }))
})

const CONFIRMATIONS = ['+10 XP. Je retire tout ce que j\'ai dit.', '+10 XP. Regarde-toi, tout responsable.', '+10 XP. Continue, je commence à t\'apprécier.']
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const d = e.notification.data || {}
  // Bouton « ✓ » : on coche la mission sans ouvrir l'app
  if (e.action && e.action.startsWith('m:')) {
    const mission = e.action.slice(2)
    e.waitUntil(fetch('/api/action', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mission, jour: d.jour, sig: (d.sigs || {})[mission] }),
    }).then((r) => self.registration.showNotification(r.ok ? '✓ C\'est noté' : '✗ Pas pu cocher', {
      body: r.ok ? CONFIRMATIONS[Math.floor(Math.random() * CONFIRMATIONS.length)] : 'Ouvre l\'app pour la cocher à la main.',
      tag: 'action-mission', icon: '/icone-192.png', badge: '/badge-96.png', data: { onglet: 'vie' },
    })).catch(() => self.registration.showNotification('📴 Pas de réseau', {
      body: 'Coche-la dans l\'app quand tu as du réseau.', tag: 'action-mission', icon: '/icone-192.png', badge: '/badge-96.png', data: { onglet: 'vie' },
    })))
    return
  }
  const url = `/?onglet=${d.onglet ?? 'jour'}`
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((fenetres) => {
    for (const f of fenetres) { f.navigate(url); return f.focus() }
    return self.clients.openWindow(url)
  }))
})
