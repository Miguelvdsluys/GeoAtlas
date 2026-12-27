/**
 * Loaded by the service worker (see vite.config.ts). Versions before 28 December 2026 kept a stored copy of the
 * privacy policy and only made way for a new version once every tab was closed. If such a version is still active,
 * take over right away. Newer versions never store that page, so for them this does nothing and the page itself
 * picks the moment to update (src/lib/pwa.ts).
 */
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (!name.includes('-precache-')) continue;
      const stored = await (await caches.open(name)).keys();
      if (stored.some((r) => new URL(r.url).pathname === '/privacy.html')) { await self.skipWaiting(); return; }
    }
  })());
});
