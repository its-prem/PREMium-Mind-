import { useEffect, useState } from 'react';
import { PRODUCTS } from '../data/storeData';
import { SITE_API } from './api';
import { getPdfSession, isAppOnlyCourse } from './session';
import { normalizeOpenLink } from './openLink';
import { isKnownTemplate } from './resumeTemplates';
import { setOwned } from './purchases';

/**
 * The store's products come from the same `courses` table the admin panel edits (api.php).
 * src/data/storeData.js keeps a built-in list as a fallback, which is only shown when the server
 * cannot be reached or has no products yet.
 *
 * How a `courses` row becomes a product:
 *   category      notes | ebooks | resume | important | videos | projects (report-writing counts as projects)
 *   demo_link     for resume rows:  template:modern | template:classic | template:compact
 *   pdf_file      only filled in by the server when THIS user owns the course
 *   btn_type      coming_soon / disabled  ->  shown, but cannot be bought
 */

const EVENT = 'pm-catalog-changed';
const FRESH_MS = 60 * 1000;
const ACCENTS = { modern: '#2563eb', classic: '#18181b', compact: '#059669' };

const state = { status: 'idle', source: 'local', loadedAt: 0, promise: null };

// The last store list is kept in the browser and drawn at once on the next visit, while the fresh one is on its way.
// Only what every visitor may see is kept (no file path, no paid link); such a product is marked "stale".
const CACHE_KEY = 'pm_catalog_cache';

try {
  const saved = JSON.parse(localStorage.getItem(CACHE_KEY) || '[]');
  if (Array.isArray(saved) && saved.length && saved.every((p) => p && p.id && p.category)) {
    PRODUCTS.splice(0, PRODUCTS.length, ...saved.map((p) => ({ ...p, stale: true })));
    state.source = 'server';
  }
} catch {
  /* no cache */
}

function remember(products) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(products.map((p) => ({ ...p, pdfFile: '', openLink: '' }))));
  } catch {
    /* storage full or blocked */
  }
}

const toAbsoluteImage = (img) => {
  const s = String(img || '').trim();
  if (!s) return '/small-logo.png?v=2';
  if (/^https?:\/\//i.test(s)) return s;
  return `/${s.replace(/^\/+/, '')}`;
};

const toNumber = (v) => {
  const n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? n : 0;
};

const safeLink = normalizeOpenLink; // see lib/openLink.js

function rowToProduct(row) {
  const raw = String(row.category || '').trim().toLowerCase();
  let category = 'notes';
  if (['notes', 'ebooks', 'resume', 'important', 'videos'].includes(raw)) category = raw;
  else if (raw === 'projects' || raw === 'report-writing') category = 'projects';

  const tpl = (/template:\s*([a-z0-9_-]+)/i.exec(String(row.demo_link || '')) || [])[1];
  const template = category === 'resume' ? (isKnownTemplate(tpl) ? String(tpl).toLowerCase() : 'modern') : undefined;
  const blocked = ['coming_soon', 'disabled', 'disabled_look'].includes(String(row.btn_type || ''));
  const image = toAbsoluteImage(row.image);

  return {
    id: Number(row.id),
    category,
    template,
    accent: template ? ACCENTS[template] || '#2563eb' : undefined,
    badge: String(row.badge || ''),
    title: String(row.title || ''),
    desc1: String(row.desc1 || ''),
    image,
    sampleImg: image,
    price: toNumber(row.price),
    oldPrice: toNumber(row.old_price),
    rating: '',
    timer: '',
    btnType: blocked ? (String(row.btn_type) === 'coming_soon' ? 'coming_soon' : 'disabled') : 'buy', // coming_soon = "Coming Soon"; disabled / disabled_look = greyed out with the admin's text
    // The admin's "Button text". A product switched from "Coming Soon" to clickable often still has the old words: then "Buy Now".
    btnText: !blocked && /coming\s*soon/i.test(String(row.btn_text || '')) ? 'Buy Now' : String(row.btn_text || '').trim(),
    desc2: String(row.desc2 || '').trim(), // "Bullet point 2"
    allowDownload: Number(row.allow_download) === 1, // admin: download rule (see lib/downloadMode.js)
    downloadAt: String(row.download_at || ''),
    hasPdf: Number(row.has_pdf) === 1 || !!row.pdf_file,
    videoCount: Number(row.video_count) || 0, // Video course: how many lectures it has (the lectures themselves are served to buyers only)
    hasQa: Number(row.has_qa) === 1, // Important Questions product with text to read (the text itself is served to buyers only)
    showTnc: Number(row.show_tnc) === 1, // admin switch: the buyer must accept the terms before paying
    tncText: String(row.tnc_text || ''),
    pdfFile: String(row.pdf_file || ''), // empty unless this user owns it
    // A link set in the admin (e.g. the D2D PYQ page). The server only sends it to buyers, so "Open" goes there.
    // Used only when the product has no PDF / questions of its own (the PDF always opens first).
    openLink: safeLink(row.website_link),
    demoSrc: '',
    showPreview: Number(row.show_preview) === 1 || String(row.btn_type) === 'preview_buy', // "Show Preview card" switch, or the button style "Preview (Demo) + Buy" // admin switch "Show Preview card": the Quick Preview button is drawn only when it is ON
    appOnly: isAppOnlyCourse(row), // the store shows it only inside the Android app (Store.jsx)
    fromServer: true,
  };
}

/** Fetch the products (and which ones this user owns) from api.php. */
export function loadCatalog(force = false) {
  if (state.promise) return state.promise;
  if (!force && state.status === 'ready' && Date.now() - state.loadedAt < FRESH_MS) {
    return Promise.resolve(state);
  }

  state.status = 'loading';
  window.dispatchEvent(new Event(EVENT));

  const token = getPdfSession();
  state.promise = (async () => {
    try {
      const res = await fetch(`${SITE_API}/api.php`, {
        headers: token ? { 'X-PM-Session': token } : {},
        cache: 'no-store',
      });
      const rows = await res.json();
      if (!Array.isArray(rows)) throw new Error('bad catalog');

      // App-only products are kept in the list too: they are hidden in a normal browser and shown in the Android app at the moment
      // the store is drawn (Store.jsx), so it works even when the app marks itself a moment after the page started.
      const live = rows.filter((r) => Number(r.id) > 0 && !Number(r.is_deleted));
      if (live.length) {
        PRODUCTS.splice(0, PRODUCTS.length, ...live.map(rowToProduct));
        state.source = 'server';
        remember(PRODUCTS);
      }
      if (token) setOwned(live.filter((r) => Number(r.is_enrolled) === 1).map((r) => r.id));
      state.status = 'ready';
    } catch {
      state.status = 'error';
    } finally {
      state.loadedAt = Date.now();
      state.promise = null;
      window.dispatchEvent(new Event(EVENT));
    }
    return state;
  })();
  return state.promise;
}

export const catalogSource = () => state.source;

/** The product with its fresh details (price, file). A saved copy waits for the server; null when it did not answer. */
export async function freshProduct(product) {
  if (!product?.stale) return product;
  await loadCatalog();
  const now = PRODUCTS.find((p) => p.id === product.id);
  return now && !now.stale ? now : null;
}

/** Re-renders the component when the catalog changes, and starts loading it. */
export function useCatalog() {
  const [, bump] = useState(0);
  useEffect(() => {
    const handler = () => bump((n) => n + 1);
    window.addEventListener(EVENT, handler);
    loadCatalog();
    return () => window.removeEventListener(EVENT, handler);
  }, []);
  return { status: state.status, source: state.source, products: PRODUCTS };
}
