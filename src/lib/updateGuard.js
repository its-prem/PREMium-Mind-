/**
 * After a new version of the site is uploaded, a page that was already open (or an old saved copy of it) can ask for a
 * file that no longer exists, and the visitor saw a 404 / 500 screen. Vite tells us when that happens
 * ("vite:preloadError"): we reload the page once, so it picks up the new files, instead of showing an error.
 */
const KEY = 'pm_reload_for_update';

if (typeof window !== 'undefined' && !window.__pmUpdateGuard) {
  window.__pmUpdateGuard = true;
  window.addEventListener('vite:preloadError', (event) => {
    let last = 0;
    try {
      last = Number(sessionStorage.getItem(KEY) || 0);
    } catch {
      /* storage blocked */
    }
    if (Date.now() - last < 30000) return; // already tried a moment ago: let the normal error screen show
    event.preventDefault();
    try {
      sessionStorage.setItem(KEY, String(Date.now()));
    } catch {
      /* storage blocked */
    }
    window.location.reload();
  });
}
