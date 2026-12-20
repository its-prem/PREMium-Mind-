/**
 * Tells the admin when something breaks for a visitor (Admin -> Error report; server/error_report.php).
 * It catches: script errors, page crashes (ErrorBoundary), files that did not load, and requests to our server
 * that failed, answered with a server error or took very long. Reports wait in the browser while the
 * connection is down and go when it is back. No email, token, form value or ?query part is sent.
 */
import { SITE_API } from './api';

const URL_REPORT = `${SITE_API}/error_report.php`;
const QUEUE_KEY = 'pm_error_queue';
const QUEUE_MAX = 20;
const PER_VISIT_MAX = 25;
const SLOW_MS = 20000;
const REPEAT_MS = 5 * 60 * 1000;
// asked again and again in the background: one miss on a phone network means nothing
const POLLED = '/maintenance_status.php';
let polledMisses = 0;

const recent = new Map();
let count = 0;
let leaving = false;
let sending = false;
let timer = null;
let send = null; // the untouched fetch

export function cleanText(v, max) {
  return String(v ?? '')
    .replace(/\?[^\s"')]*/g, '')
    .replace(/[^\s@/]+@[^\s@/]+\.[a-z]{2,}/gi, '[email]')
    .replace(/[A-Za-z0-9_-]{32,}(\.[A-Za-z0-9_-]+)*/g, '[long]')
    .replace(/\d{9,}/g, '[number]')
    .trim()
    .slice(0, max);
}

function device() {
  const ua = navigator.userAgent;
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : 'Other';
  const app = window.PMAppSigner ? 'App' : /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  return `${os}, ${app}`;
}

const read = () => {
  try {
    const q = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
    return Array.isArray(q) ? q : [];
  } catch {
    return [];
  }
};
const write = (q) => {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(q.slice(-QUEUE_MAX)));
  } catch {
    /* storage blocked or full */
  }
};

async function flush() {
  if (sending || !send || navigator.onLine === false) return;
  const batch = read().slice(0, 10);
  if (!batch.length) return;
  sending = true;
  try {
    // a plain string body: no CORS pre-check, one request only
    const res = await send(URL_REPORT, { method: 'POST', body: JSON.stringify({ errors: batch }), mode: 'cors', credentials: 'omit', keepalive: true });
    // taken, or refused for good (not uploaded yet, too big): drop. A busy / broken server keeps them for later.
    if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 429)) write(read().slice(batch.length));
  } catch {
    /* connection still down: they stay in the queue */
  } finally {
    sending = false;
  }
}

/** kind: crash | script | server | network | slow | load */
export function reportError(kind, message, detail = '') {
  const msg = cleanText(message, 300);
  if (!msg || count >= PER_VISIT_MAX) return;
  const key = `${kind}|${msg}`;
  if (Date.now() - (recent.get(key) || 0) < REPEAT_MS) return;
  recent.set(key, Date.now());
  count += 1;
  write([...read(), { kind, message: msg, detail: cleanText(detail, 1000), page: cleanText(window.location.pathname, 200), device: device() }]);
  clearTimeout(timer);
  timer = setTimeout(flush, 1500);
}

function watchFetch() {
  const next = window.fetch.bind(window);
  send = next;
  window.fetch = async (input, init) => {
    let file = '';
    try {
      const url = new URL(typeof input === 'string' ? input : input?.url || String(input), window.location.href);
      if (url.origin === new URL(SITE_API).origin && !url.pathname.endsWith('/error_report.php')) file = url.pathname;
    } catch {
      /* not a normal address */
    }
    if (!file) return next(input, init);
    const started = Date.now();
    try {
      const res = await next(input, init);
      const ms = Date.now() - started;
      if (file.endsWith(POLLED)) polledMisses = 0;
      if (res.status >= 500) reportError('server', `${file} answered ${res.status}`);
      else if (ms > SLOW_MS && !document.hidden) reportError('slow', `${file} is very slow`, `${Math.round(ms / 1000)} seconds`);
      return res;
    } catch (err) {
      // cancelled requests, leaving the page and a phone without internet are not faults of the site
      // an app or tab in the background is often cut off by the phone itself
      const real = err?.name !== 'AbortError' && !leaving && !document.hidden && navigator.onLine !== false;
      if (real && (!file.endsWith(POLLED) || (polledMisses += 1) >= 3)) {
        reportError('network', `${file} could not be reached`, `${err?.message || ''} after ${Math.round((Date.now() - started) / 1000)} seconds`);
      }
      throw err;
    }
  };
}

export function installErrorReport() {
  if (typeof window === 'undefined' || window.__pmErrorReport) return;
  // only on the real website (to test on this computer: localStorage pm_error_test = 1)
  let testing = false;
  try {
    testing = localStorage.getItem('pm_error_test') === '1';
  } catch {
    /* storage blocked */
  }
  if (!testing && (!import.meta.env.PROD || window.location.hostname === 'localhost')) return;
  window.__pmErrorReport = true;
  watchFetch();

  window.addEventListener(
    'error',
    (e) => {
      const el = e.target;
      if (el && el !== window) {
        // a script or style file that did not load (pictures are left out)
        const src = el.tagName === 'SCRIPT' ? el.src : el.tagName === 'LINK' && el.rel === 'stylesheet' ? el.href : '';
        // our site never loads code from "blob:" or "data:": those are put into the page by the browser or an add-on
        if (src && /^https?:/i.test(src) && !leaving) reportError('load', `File did not load: ${src}`);
        return;
      }
      // errors of browser add-ons and of other websites' scripts are not ours
      if (!e.message || e.message === 'Script error.' || /extension:\/\//.test(e.filename || '') || /ResizeObserver loop/.test(e.message)) return;
      reportError('script', e.message, e.error?.stack || `${e.filename}:${e.lineno}`);
    },
    true,
  );
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason;
    // failed requests are already reported above
    if (!r || r.name === 'AbortError' || /Failed to fetch|NetworkError|Load failed/i.test(r.message || '') || /extension:\/\//.test(r.stack || '')) return;
    reportError('script', r.message || String(r), r.stack || '');
  });
  window.addEventListener('pagehide', () => { leaving = true; });
  window.addEventListener('beforeunload', () => { leaving = true; });
  window.addEventListener('pageshow', () => { leaving = false; });
  window.addEventListener('online', flush);
  setInterval(flush, 60000);
  setTimeout(flush, 4000); // reports left from the last visit
}
