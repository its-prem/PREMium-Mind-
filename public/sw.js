/* PREMium Mind service worker - keeps the app opening fast / offline-friendly. It NEVER touches the API,
   PDFs, payments or login: only this site's own page shell and its hashed /assets files. */
const CACHE = 'pm-shell-v3'; // v3 wipes the copies the old worker kept by mistake (a page saved in place of a script)
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/', '/pm-logo.png'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // API / Firebase / Cashfree: never
  if (/^\/(admin|payment-return|login)/.test(url.pathname) && req.mode === 'navigate') return;
  if (req.mode === 'navigate') {
    // pages: network first, the cached home page when offline
    e.respondWith(fetch(req).catch(() => caches.match('/')));
    return;
  }
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) {
    // hashed files never change: cache first
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        // keep only real files: a missing script can come back as an HTML page, which must never be kept
        const type = res.headers.get('content-type') || '';
        if (res.ok && !/text\/html/i.test(type)) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      }))
    );
  }
});

/* New JUT notice: the push has no text, so ask the server what it is (server/jut_push.php). */
self.addEventListener('push', (e) => {
  e.waitUntil(
    fetch('https://premind.diplomawallah.in/jut_push.php?latest=1', { cache: 'no-store' })
      .then((r) => r.json())
      .catch(() => ({}))
      .then((d) =>
        self.registration.showNotification(d.head || (d.count > 1 ? `${d.count} new JUT notices` : 'New JUT notice'), {
          body: d.title || 'Open to read it.',
          icon: d.head ? '/small-logo.png' : '/jut-logo.png',
          tag: d.head ? 'pm-message' : 'jut-notice',
          renotify: true,
          data: { url: d.url },
        })
      )
  );
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = String((e.notification.data && e.notification.data.url) || '');
  e.waitUntil(self.clients.openWindow(/^\/(?![/\\])/.test(url) ? url : '/notices')); // only pages of this website
});
