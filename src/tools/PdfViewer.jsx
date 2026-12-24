import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { loadPdfJs, PDF_FONTS } from '../lib/pdfViewer';
import { downloadBlob, formatBytes } from '../lib/cdn';
import { DownloadIcon, pdfPages, safeName } from './shared';
import { createPortal } from 'react-dom';
import { isSlides, openSlides } from '../lib/slides';
import '../pages/Tools.css';

const ZOOMS = [1, 1.5, 2, 3, 4]; // 1 = whole page fits the screen
const ZOOM_MAX = 4;
const NIGHT_KEY = 'pm_reader_dark'; // the same choice as in the course reader
const PLACE_KEY = 'pm_pdf_place'; // the page each saved file was left on: [[id, page], ...], newest first

const kept = (key) => {
  try {
    return localStorage.getItem(key) || '';
  } catch {
    return '';
  }
};
const keep = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* it just is not remembered */
  }
};
const places = () => {
  try {
    const list = JSON.parse(kept(PLACE_KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

/** One slide of a presentation, scaled to cssW. It sits in a shadow root, so the site's own styles do not change it. */
function Slide({ deck, n, cssW }) {
  const host = useRef(null);
  useEffect(() => {
    const el = host.current;
    const root = el.shadowRoot || el.attachShadow({ mode: 'open' });
    try {
      root.replaceChildren(deck.draw(n - 1));
    } catch {
      root.replaceChildren('This slide could not be drawn.');
    }
    return () => root.replaceChildren();
  }, [deck, n]);
  return <div ref={host} className="tl-vw-slide" style={{ width: deck.w, height: deck.h, transform: `scale(${cssW / deck.w})` }} />;
}

/** One page, drawn sharply (device pixel ratio) only when it is near the screen. */
function Page({ doc, pic, deck, n, size, cssW, root }) {
  const holder = useRef(null);
  const canvasRef = useRef(null);
  const [near, setNear] = useState(false);
  // while the zoom is still changing the page is only stretched; the sharp picture is drawn once it settles
  const [drawW, setDrawW] = useState(cssW);
  useEffect(() => {
    const t = setTimeout(() => setDrawW(cssW), 160);
    return () => clearTimeout(t);
  }, [cssW]);

  useEffect(() => {
    const el = holder.current;
    if (!el) return undefined;
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { root, rootMargin: '900px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [root]);

  useEffect(() => {
    if (!near || !doc) return undefined;
    let dead = false;
    let task = null;
    (async () => {
      const page = await doc.getPage(n);
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const pixelW = Math.min(4000, Math.round(drawW * dpr));
      const view = page.getViewport({ scale: pixelW / size.w });
      const canvas = canvasRef.current;
      if (!canvas || dead) return;
      canvas.width = Math.floor(view.width);
      canvas.height = Math.floor(view.height);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      task = page.render({ canvasContext: ctx, viewport: view });
      try {
        await task.promise;
      } catch {
        /* cancelled while resizing */
      }
    })();
    return () => {
      dead = true;
      task?.cancel?.();
    };
  }, [near, doc, n, size, drawW]);

  return (
    <div
      ref={holder}
      className="tl-vw-page"
      data-page={n}
      style={{ width: cssW, height: (cssW * size.h) / size.w }}
    >
      {deck ? near && <Slide deck={deck} n={n} cssW={cssW} /> : pic ? <img src={pic} alt="" draggable="false" /> : <canvas ref={canvasRef} style={{ width: '100%', height: '100%' }} />}
    </div>
  );
}

/**
 * Full-screen PDF viewer: the page fills the width, in original quality; a tap hides everything else.
 * Also shows a photo (as one page) and a presentation (.pptx). placeId: opens the file on the page where it was left last time.
 * onShare: shows a Share button; onDownload: used instead of the plain download.
 * onKeep: a Save button in place of Download, for a file that is not kept yet.
 * noSave: no Download button. driveId: a Google Drive file, shown in Drive's own preview; image: the address of a photo (no file then).
 * Props: file (Blob/File), name (with or without .pdf), onRename(newBase) optional, onClose,
 * startPage (which page to show first, default 1).
 */
export default function PdfViewer({ file, name, onRename, onClose, startPage = 1, suffix = '', placeId, onShare, onDownload, onKeep, noSave, driveId, image }) {
  const scroller = useRef(null);
  const [doc, setDoc] = useState(null);
  const [sizes, setSizes] = useState([]); // [{ w, h }] in PDF points
  const [pic, setPic] = useState(''); // the address of a photo
  const [deck, setDeck] = useState(null); // an open presentation
  const [night, setNight] = useState(() => kept(NIGHT_KEY) === '1');
  const [firstPage] = useState(() => (placeId && places().find(([id]) => id === placeId)?.[1]) || startPage);
  const [error, setError] = useState('');
  const [zoom, setZoom] = useState(1);
  const [box, setBox] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [current, setCurrent] = useState(1);
  const [label, setLabel] = useState(name.replace(/\.(pdf|pptx)$/i, ''));
  const [note, setNote] = useState('');
  const [bare, setBare] = useState(false); // a tap on the page hides the bars, another one brings them back
  const [strip, setStrip] = useState(false); // the row of small pages
  const [minis, setMinis] = useState([]); // [{ n, url }]

  // The phone's Back button should close the viewer only, not leave the whole Tools page.
  // We add one history entry while the viewer is open; Back removes it and closes the viewer.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const marker = `tlViewer${Date.now()}`;
    let pushed = false;
    let closedByBack = false;
    const onPop = () => {
      closedByBack = true;
      closeRef.current();
    };
    // Delayed by a tick so React's double-run in development does not push twice
    const timer = setTimeout(() => {
      window.history.pushState({ ...window.history.state, [marker]: true }, '');
      pushed = true;
      window.addEventListener('popstate', onPop);
    }, 0);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('popstate', onPop);
      // Closed with the X button: remove the entry we added so Back works normally afterwards
      if (pushed && !closedByBack && window.history.state && window.history.state[marker]) {
        window.history.back();
      }
    };
  }, []);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  useEffect(() => {
    if (!file && !image) return undefined;
    let dead = false;
    let url = '';
    let shown = null;
    (async () => {
      try {
        if (file && isSlides(file)) {
          const d = await openSlides(file);
          if (dead) {
            d.close();
            return;
          }
          shown = d;
          setSizes(Array.from({ length: d.count }, () => ({ w: d.w, h: d.h })));
          setDeck(d);
          return;
        }
        if (image || file.type.startsWith('image/')) {
          url = image || URL.createObjectURL(file);
          const img = new Image();
          img.src = url;
          await img.decode();
          if (dead) return;
          setSizes([{ w: img.naturalWidth, h: img.naturalHeight }]);
          setPic(url);
          return;
        }
        const pdfjs = await loadPdfJs();
        const data = new Uint8Array(await file.arrayBuffer());
        const d = await pdfjs.getDocument({ ...PDF_FONTS, data }).promise;
        const list = [];
        for (let n = 1; n <= d.numPages; n += 1) {
          const p = await d.getPage(n);
          const v = p.getViewport({ scale: 1 });
          list.push({ w: v.width, h: v.height });
        }
        if (dead) return;
        setSizes(list);
        setDoc(d);
      } catch (e) {
        if (!dead) setError(e.message || 'Could not open this PDF.');
      }
    })();
    return () => {
      dead = true;
      shown?.close();
      if (url && !image) URL.revokeObjectURL(url);
    };
  }, [file, image]);

  // Zoom: pinch with two fingers, double-tap, or Ctrl + mouse wheel. The point under the fingers stays where it is.
  const anchor = useRef(null);
  const zoomRef = useRef(1);
  zoomRef.current = zoom;
  const zoomAt = (next, cx, cy) => {
    const el = scroller.current;
    const z = Math.max(1, Math.min(ZOOM_MAX, next));
    if (!el || z === zoomRef.current) return;
    const r = el.getBoundingClientRect();
    anchor.current = {
      fx: (el.scrollLeft + cx - r.left) / Math.max(1, el.scrollWidth),
      fy: (el.scrollTop + cy - r.top) / Math.max(1, el.scrollHeight),
      cx: cx - r.left,
      cy: cy - r.top,
    };
    zoomRef.current = z;
    setZoom(z);
  };
  useLayoutEffect(() => {
    const a = anchor.current;
    const el = scroller.current;
    if (!a || !el) return;
    anchor.current = null;
    el.scrollLeft = a.fx * el.scrollWidth - a.cx;
    el.scrollTop = a.fy * el.scrollHeight - a.cy;
  }, [zoom]);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return undefined;
    let startDist = 0;
    let startZoom = 1;
    let lastTap = 0;
    let lastX = 0;
    let lastY = 0;
    let multi = false;
    let tapTimer = 0;
    let from = null;
    const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const onStart = (e) => {
      if (e.touches.length === 2) {
        multi = true;
        startDist = dist(e.touches);
        startZoom = zoomRef.current;
      } else from = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    };
    const onMove = (e) => {
      if (e.touches.length !== 2 || startDist <= 0) return;
      e.preventDefault();
      const cx = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      const cy = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      zoomAt(startZoom * (dist(e.touches) / startDist), cx, cy);
    };
    const onEnd = (e) => {
      if (e.touches.length < 2) startDist = 0;
      if (e.touches.length === 0) {
        if (multi) {
          multi = false;
          lastTap = 0;
          return;
        }
        const t = e.changedTouches[0];
        const now = Date.now();
        if (now - lastTap < 320 && Math.hypot(t.clientX - lastX, t.clientY - lastY) < 30) {
          clearTimeout(tapTimer);
          zoomAt(zoomRef.current > 1.05 ? 1 : 2.5, t.clientX, t.clientY);
          lastTap = 0;
        } else {
          lastTap = now;
          lastX = t.clientX;
          lastY = t.clientY;
          // a tap that did not scroll, and is not the first half of a double tap
          if (from && Math.hypot(t.clientX - from.x, t.clientY - from.y) < 8) tapTimer = setTimeout(() => setBare((b) => !b), 330);
        }
      }
    };
    const onWheel = (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      zoomAt(zoomRef.current * Math.exp(-Math.max(-30, Math.min(30, e.deltaY)) * 0.01), e.clientX, e.clientY);
    };
    const onDbl = (e) => zoomAt(zoomRef.current > 1.05 ? 1 : 2.5, e.clientX, e.clientY);
    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd, { passive: true });
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('dblclick', onDbl);
    return () => {
      clearTimeout(tapTimer);
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('dblclick', onDbl);
    };
  }, []);

  // Measure the reading area
  useEffect(() => {
    const el = scroller.current;
    if (!el) return undefined;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Which page is on screen. Several can be: the one asked for with the buttons counts until the reader scrolls.
  const aim = useRef(0);
  useEffect(() => {
    const el = scroller.current;
    if (!el || !sizes.length) return undefined;
    const free = () => {
      aim.current = 0;
    };
    const onScroll = () => {
      if (aim.current) {
        setCurrent(aim.current);
        return;
      }
      const mid = el.scrollTop + el.clientHeight / 2;
      const pages = [...el.querySelectorAll('.tl-vw-page')];
      let best = 1;
      pages.forEach((p) => {
        if (p.offsetTop <= mid) best = Number(p.dataset.page);
      });
      if (el.scrollTop < 4) best = 1;
      else if (el.scrollTop + el.clientHeight > el.scrollHeight - 4) best = pages.length;
      setCurrent(best);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    ['pointerdown', 'touchstart', 'wheel'].forEach((name) => el.addEventListener(name, free, { passive: true }));
    onScroll();
    return () => {
      el.removeEventListener('scroll', onScroll);
      ['pointerdown', 'touchstart', 'wheel'].forEach((name) => el.removeEventListener(name, free));
    };
  }, [sizes]);

  // Jump to the page that was tapped once the pages are laid out
  useEffect(() => {
    if (!sizes.length || firstPage <= 1) return undefined;
    const t = setTimeout(() => {
      aim.current = Math.min(firstPage, sizes.length);
      setCurrent(aim.current);
      scroller.current?.querySelector(`[data-page="${firstPage}"]`)?.scrollIntoView({ block: 'center' });
    }, 60);
    return () => clearTimeout(t);
  }, [sizes, firstPage]);

  // remember the page of a saved file
  useEffect(() => {
    if (!placeId || sizes.length < 2) return undefined;
    const t = setTimeout(() => {
      const rest = places().filter(([id]) => id !== placeId);
      keep(PLACE_KEY, JSON.stringify(current > 1 ? [[placeId, current], ...rest].slice(0, 60) : rest));
    }, 700);
    return () => clearTimeout(t);
  }, [placeId, sizes, current]);

  // the small pages are drawn the first time the row is opened
  useEffect(() => {
    if (!strip || deck || minis.length) return undefined;
    let dead = false;
    pdfPages(file, { max: 80, width: 96, onPage: (p) => !dead && setMinis((cur) => [...cur, p]), stopped: () => dead }).catch(() => {});
    return () => {
      dead = true;
      setMinis([]);
    };
  }, [strip, file]); // eslint-disable-line
  const row = useRef(null);
  useEffect(() => {
    const el = row.current?.querySelector('.is-on');
    if (el) row.current.scrollTo({ left: el.offsetLeft - row.current.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' });
  }, [current, strip, minis.length]);

  // The whole page when it stays readable, otherwise the full width (a phone held sideways)
  const fitW = (s) => {
    const wide = box.w - 16;
    return Math.max(120, Math.min(wide, Math.max(Math.min(wide, 520), (box.h - 170) * (s.w / s.h))));
  };

  const goto = (n) => {
    aim.current = n;
    setCurrent(n);
    const el = scroller.current?.querySelector(`[data-page="${n}"]`);
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };

  const outName = safeName(label + suffix, 'pdf', 'document');
  const total = sizes.length;
  const word = deck ? 'slide' : 'page';

  const middle = () => {
    const r = scroller.current.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  };

  return createPortal(
    <div className={`tl-vw ${bare ? 'is-bare' : ''} ${night ? 'is-night' : ''}`} role="dialog" aria-modal="true" aria-label={label} onContextMenu={noSave ? (e) => e.preventDefault() : undefined}>
      <div className="tl-vw-top" style={{ '--read': total ? current / total : 0 }}>
        <button type="button" className="tl-vw-exit" aria-label="Close viewer" onClick={onClose}>
          <ion-icon name="arrow-back-outline"></ion-icon>
        </button>
        <div className="tl-vw-name">
          {onRename ? (
            <label>
              <input
                value={label}
                aria-label="File name"
                onChange={(e) => {
                  setLabel(e.target.value);
                  onRename(e.target.value);
                }}
              />
              <ion-icon name="create-outline"></ion-icon>
            </label>
          ) : (
            <b>{label}</b>
          )}
          <small role="status">{note || (total ? `${pic ? 'Photo' : `${total} ${word}${total === 1 ? '' : 's'}`}${file ? `, ${formatBytes(file.size)}` : ''}` : driveId ? 'PDF' : 'Opening...')}</small>
        </div>
        {onShare && (
          <button type="button" className="tl-vw-share" aria-label="Share" onClick={onShare}>
            <ion-icon name="paper-plane-outline"></ion-icon>
          </button>
        )}
        {onKeep && (
          <button type="button" className="tl-vw-save is-keep" onClick={onKeep}>
            <ion-icon name="folder-outline"></ion-icon>
            <span>Save</span>
          </button>
        )}
        {!onKeep && !noSave && <button
          type="button"
          className="tl-vw-save"
          aria-label="Download"
          onClick={() => {
            if (onDownload) {
              onDownload();
              return;
            }
            downloadBlob(file, outName);
            setNote('Downloaded');
            setTimeout(() => setNote(''), 2500);
          }}
        >
          <DownloadIcon />
          <span>Download</span>
        </button>}
      </div>

      <div className="tl-vw-body" ref={scroller}>
        {error && (
          <p className="tl-vw-msg">
            <ion-icon name="lock-closed-outline"></ion-icon>
            {/password/i.test(error) ? 'This PDF is locked with a password.' : 'This file could not be opened.'}
          </p>
        )}
        {driveId && <iframe className="tl-vw-drive" src={`https://drive.google.com/file/d/${driveId}/preview`} title={name} sandbox="allow-scripts allow-same-origin allow-forms" />}
        {!error && !total && !driveId && <p className="tl-vw-msg"><i className="tl-vw-spin" />Opening...</p>}
        {(doc || pic || deck) &&
          sizes.map((s, i) => (
            <Page key={i} doc={doc} pic={pic} deck={deck} n={i + 1} size={s} cssW={Math.round(fitW(s) * zoom)} root={scroller.current} />
          ))}
      </div>

      {total > 0 && (
        <div className="tl-vw-low">
          {strip && (
            <div className="tl-vw-row" ref={row}>
              {minis.map((p) => (
                <button key={p.n} type="button" className={p.n === current ? 'is-on' : ''} aria-label={`Go to page ${p.n}`} onClick={() => goto(p.n)}>
                  <img src={p.url} alt="" draggable="false" />
                  <i>{p.n}</i>
                </button>
              ))}
              {deck && sizes.map((s, i) => (
                <button key={i} type="button" className={i + 1 === current ? 'is-on' : ''} aria-label={`Go to slide ${i + 1}`} onClick={() => goto(i + 1)}>
                  <Page deck={deck} n={i + 1} size={s} cssW={Math.round((78 * s.w) / s.h)} root={row.current} />
                  <i>{i + 1}</i>
                </button>
              ))}
              {!deck && !minis.length && <i className="tl-vw-spin" />}
            </div>
          )}
          <div className="tl-vw-bar">
            {total > 1 && (
              <>
                <button type="button" className={strip ? 'is-on' : ''} aria-pressed={strip} aria-label="Show all pages" onClick={() => setStrip(!strip)}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h5v6H5zM14 5h5v6h-5zM5 14h5v5H5zM14 14h5v5h-5z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>
                </button>
                <button type="button" disabled={current <= 1} onClick={() => goto(current - 1)} aria-label="Previous page">
                  <ion-icon name="chevron-back-outline"></ion-icon>
                </button>
                <span><b>{current}</b> / {total}</span>
                <button type="button" disabled={current >= total} onClick={() => goto(current + 1)} aria-label="Next page">
                  <ion-icon name="chevron-forward-outline"></ion-icon>
                </button>
                <u />
              </>
            )}
            <button type="button" className="is-minus" disabled={zoom <= 1.001} onClick={() => zoomAt([...ZOOMS].reverse().find((z) => z < zoom - 0.05) || 1, ...middle())} aria-label="Zoom out">
              <ion-icon name="remove-outline"></ion-icon>
            </button>
            <button type="button" className="is-zoom" aria-label="Fit the page" onClick={() => zoomAt(1, ...middle())}>
              {Math.round(zoom * 100)}%
            </button>
            <button type="button" disabled={zoom >= ZOOM_MAX - 0.001} onClick={() => zoomAt(ZOOMS.find((z) => z > zoom + 0.05) || ZOOM_MAX, ...middle())} aria-label="Zoom in">
              <ion-icon name="add-outline"></ion-icon>
            </button>
            {doc && (
              <button
                type="button"
                aria-label={night ? 'Light pages' : 'Dark pages'}
                aria-pressed={night}
                onClick={() => {
                  keep(NIGHT_KEY, night ? '0' : '1');
                  setNight(!night);
                }}
              >
                <ion-icon name={night ? 'sunny-outline' : 'moon-outline'}></ion-icon>
              </button>
            )}
          </div>
        </div>
      )}
    </div>,
    document.body
  );
}
