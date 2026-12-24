/**
 * Coming Back to a page puts it exactly where it was, at once, and keeps it there.
 * Without this the page starts at the top and slides down to the old place (the site scrolls smoothly),
 * because the page content is still loading when the browser first tries to restore it.
 */
const STORE = 'pm_scrollpos';

const read = () => {
  try {
    return JSON.parse(sessionStorage.getItem(STORE) || '{}');
  } catch {
    return {};
  }
};
const keyNow = () => `${window.location.pathname}|${(window.history.state && window.history.state.key) || ''}`;

if (typeof window !== 'undefined' && !window.__pmScrollKeeper) {
  window.__pmScrollKeeper = true;
  let raf = 0;
  const save = () => {
    raf = 0;
    try {
      const all = read();
      all[keyNow()] = Math.round(window.scrollY);
      const keys = Object.keys(all);
      if (keys.length > 40) delete all[keys[0]];
      sessionStorage.setItem(STORE, JSON.stringify(all));
    } catch {
      /* private mode */
    }
  };
  window.addEventListener(
    'scroll',
    () => {
      if (!raf) raf = requestAnimationFrame(save);
    },
    { passive: true }
  );

  let timer = 0;
  let stop = () => {};
  window.addEventListener('popstate', () => {
    stop();
    const page = keyNow();
    const target = read()[page];
    if (!target) return;
    const root = document.documentElement;
    root.style.scrollBehavior = 'auto'; // jump, do not glide
    let touched = false;
    const mark = () => {
      touched = true;
    };
    ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach((t) => window.addEventListener(t, mark, { passive: true }));
    const started = Date.now();
    const tick = () => {
      if (touched || keyNow() !== page || Date.now() - started > 2500) { // also when another page was opened meanwhile
        stop();
        return;
      }
      const tall = root.scrollHeight >= target + window.innerHeight - 4; // the page has grown enough to reach the place
      if (tall && Math.abs(window.scrollY - target) > 2) window.scrollTo(0, target);
      // every frame at first (so the page never shows at the top), then a little slower
      if (Date.now() - started < 800) timer = window.requestAnimationFrame(tick);
      else timer = window.setTimeout(tick, 60);
    };
    stop = () => {
      window.clearTimeout(timer);
      window.cancelAnimationFrame(timer);
      root.style.scrollBehavior = '';
      ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach((t) => window.removeEventListener(t, mark));
      stop = () => {};
    };
    tick();
  });
}
