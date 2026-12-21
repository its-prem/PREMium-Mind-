/**
 * Teaching: open a PDF or PowerPoint (.pptx) from this device and show it one page at a time (for a class, a projector or screen share).
 * Files can be dropped anywhere on the page. What is opened or dropped is listed in the history, kept on this device
 * until deleted. Nothing is uploaded.
 * A .pptx is drawn by the pptx-preview library: no animations, and some fonts can differ from PowerPoint.
 * Keys: arrows / PageUp / PageDown / Space / Enter / Backspace change the page, Home / End jump, F is full screen,
 * + and - zoom. In full screen only the page is seen; the buttons come back when the mouse moves or on a tap.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { loadPdfJs, PDF_FONTS } from '../../lib/pdfViewer';
import { listFiles, removeFile, saveFile } from '../../lib/teachingStore';
import Icon from '../Icon';
import { useUi } from '../ui';
import '../admin-pro.css';
import TeachingThumb from './TeachingThumb';

const ZOOMS = [1, 1.25, 1.5, 2, 2.5, 3];
const MAX_PIXELS = 12e6; // a very large canvas stays blank on phones
const SLIDE_W = 960; // slides are drawn at this width, then scaled to the screen
const CAN_OPEN = /\.(pdf|pptx)$/i;
const sizeText = (n) => (n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`);

async function openPdf(data) {
  const pdfjs = await loadPdfJs();
  const pdf = await pdfjs.getDocument({ data, ...PDF_FONTS }).promise;
  return { kind: 'pdf', pdf, numPages: pdf.numPages, destroy: () => pdf.destroy() };
}

async function openPptx(data) {
  const { init } = await import('pptx-preview'); // downloaded only when a PowerPoint is opened
  const holder = document.createElement('div');
  const viewer = init(holder, { width: SLIDE_W, height: 540, mode: 'slide' });
  const pptx = await viewer.load(data.buffer);
  if (!viewer.slideCount) throw new Error('No slides');
  // the real shape of the slides (16:9, 4:3 …)
  const height = (SLIDE_W * pptx.height) / pptx.width;
  viewer.options.height = height;
  viewer.htmlRender.options.viewPort.height = height;
  Object.assign(viewer.wrapper.style, { height: `${height}px`, overflow: 'hidden', margin: '0', position: 'relative' });
  return { kind: 'pptx', viewer, holder, height, shown: 0, numPages: viewer.slideCount, destroy: () => viewer.destroy() };
}

export default function Teaching() {
  const { confirm } = useUi();
  const [history, setHistory] = useState([]);
  const [dragging, setDragging] = useState(false);
  const [note, setNote] = useState(''); // trouble with the history
  const [doc, setDoc] = useState(null);
  const [name, setName] = useState('');
  const [page, setPage] = useState(1);
  const [typed, setTyped] = useState('1');
  const [zoom, setZoom] = useState(1);
  const [full, setFull] = useState(false);
  const [idle, setIdle] = useState(false); // full screen: buttons hidden
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [box, setBox] = useState({ w: 0, h: 0 });
  const root = useRef(null);
  const stage = useRef(null);
  const canvas = useRef(null);
  const slide = useRef(null);
  const touch = useRef(null);
  const hideTimer = useRef(0);
  const opening = useRef(0); // only the newest chosen file may finish opening
  const total = doc?.numPages || 0;

  const go = useCallback((n) => setPage((cur) => Math.min(Math.max(1, Number(n) || cur), total || 1)), [total]);
  const step = useCallback((d) => setPage((cur) => Math.min(Math.max(1, cur + d), total || 1)), [total]);
  const zoomBy = useCallback((d) => setZoom((z) => ZOOMS[Math.min(Math.max(0, ZOOMS.indexOf(z) + d), ZOOMS.length - 1)]), []);

  useEffect(() => setTyped(String(page)), [page]);
  useEffect(() => () => { doc?.destroy(); }, [doc]); // free the old PDF

  const refresh = () => listFiles().then(setHistory).catch(() => setNote('This browser does not allow saving the history.'));
  useEffect(() => { refresh(); }, []);
  const remember = (file, when) =>
    saveFile(file, when)
      .then(refresh)
      .catch(() => setNote(`"${file.name}" could not be saved in the history (storage may be full).`));

  const forget = async (item) => {
    if (!(await confirm({ title: `Delete "${item.name}"?`, text: 'It is removed from the history on this device.', confirmText: 'Delete', danger: true }))) return;
    await removeFile(item.key).catch(() => setNote('Could not delete it.'));
    refresh();
  };

  // several files at once: the first is opened, the others wait in the history
  const take = (files) => {
    const list = [...files];
    const good = list.filter((f) => CAN_OPEN.test(f.name));
    const first = good[0] || list[0];
    good.slice(1).forEach((f, i) => remember(f, Date.now() - i - 1));
    open(first);
  };

  const open = async (file) => {
    if (!file) return;
    if (/\.ppt$/i.test(file.name)) {
      setError('Old .ppt files cannot be opened. In PowerPoint, save it as .pptx or PDF.');
      return;
    }
    const turn = ++opening.current;
    setError('');
    setBusy(true);
    try {
      const data = new Uint8Array(await file.arrayBuffer());
      const next = await (/\.pptx$/i.test(file.name) ? openPptx(data) : openPdf(data));
      if (turn !== opening.current) return next.destroy();
      setDoc(next);
      setName(file.name);
      setPage(1);
      setZoom(1);
      remember(file);
    } catch (e) {
      if (turn === opening.current) setError(e?.name === 'PasswordException' ? 'This PDF has a password. Open one without a password.' : 'Could not open this file. Choose a PDF or a .pptx.');
    } finally {
      if (turn === opening.current) setBusy(false);
    }
  };

  // the space the page has to fit in
  useEffect(() => {
    const el = stage.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setBox({ w: el.offsetWidth, h: el.offsetHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [doc]);

  // PowerPoint: put the slide on screen and scale it to fit
  useEffect(() => {
    const el = slide.current;
    if (doc?.kind !== 'pptx' || !el || !box.w || !box.h) return;
    const gap = full ? 0 : 24;
    const fit = Math.min((box.w - gap) / SLIDE_W, (box.h - gap) / doc.height) * zoom;
    el.style.width = `${Math.floor(SLIDE_W * fit)}px`;
    el.style.height = `${Math.floor(doc.height * fit)}px`;
    if (el.firstChild !== doc.holder) el.replaceChildren(doc.holder);
    doc.holder.style.transform = `scale(${fit})`;
    if (doc.shown === page) return;
    try {
      doc.viewer.renderSingleSlide(page - 1);
      doc.shown = page;
      setError('');
    } catch {
      setError('Could not show this slide.');
    }
  }, [doc, page, zoom, box, full]);

  // PDF: draw the current page off screen, then copy it over in one go (no white flash between pages)
  useEffect(() => {
    if (doc?.kind !== 'pdf' || !box.w || !box.h) return undefined;
    let dead = false;
    let task = null;
    (async () => {
      try {
        const pg = await doc.pdf.getPage(page);
        if (dead) return;
        const base = pg.getViewport({ scale: 1 });
        const gap = full ? 0 : 24;
        const fit = Math.min((box.w - gap) / base.width, (box.h - gap) / base.height) * zoom;
        let ratio = window.devicePixelRatio || 1;
        ratio *= Math.min(1, Math.sqrt(MAX_PIXELS / (base.width * base.height * (fit * ratio) ** 2)));
        const view = pg.getViewport({ scale: fit * ratio });
        const draft = document.createElement('canvas');
        draft.width = Math.max(1, Math.floor(view.width));
        draft.height = Math.max(1, Math.floor(view.height));
        const ctx = draft.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, draft.width, draft.height);
        task = pg.render({ canvasContext: ctx, viewport: view });
        await task.promise;
        const out = canvas.current;
        if (dead || !out) return;
        out.width = draft.width;
        out.height = draft.height;
        out.style.width = `${Math.floor(base.width * fit)}px`;
        out.style.height = `${Math.floor(base.height * fit)}px`;
        out.getContext('2d').drawImage(draft, 0, 0);
        setError('');
      } catch (e) {
        if (!dead && e?.name !== 'RenderingCancelledException') setError('Could not show this page.');
      }
    })();
    return () => {
      dead = true;
      task?.cancel();
    };
  }, [doc, page, zoom, box, full]);

  // a new page starts at its top
  useEffect(() => { stage.current?.scrollTo(0, 0); }, [page]);

  const toggleFull = useCallback(() => {
    if (full) {
      setFull(false);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    } else {
      setFull(true); // fills the window even where the browser has no real full screen
      root.current?.requestFullscreen?.({ navigationUI: 'hide' })?.catch(() => {});
    }
  }, [full]);

  useEffect(() => {
    const sync = () => { if (!document.fullscreenElement) setFull(false); };
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  // show the buttons, then hide them again after a quiet moment
  const wake = useCallback(() => {
    setIdle(false);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (!root.current?.querySelector('.tch-bar:hover, .tch-bar input:focus')) setIdle(true);
    }, 2500);
  }, []);
  useEffect(() => {
    clearTimeout(hideTimer.current);
    setIdle(full); // full screen starts with the page alone
    return () => clearTimeout(hideTimer.current);
  }, [full]);

  useEffect(() => {
    if (!doc) return undefined;
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if ((e.key === ' ' || e.key === 'Enter') && /^(BUTTON|A)$/.test(e.target.tagName)) return; // presses that button
      const k = e.key;
      if (k === 'ArrowRight' || k === 'ArrowDown' || k === 'PageDown' || k === ' ' || k === 'Enter') step(1);
      else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp' || k === 'Backspace') step(-1);
      else if (k === 'Home') go(1);
      else if (k === 'End') go(total);
      else if (k === 'f' || k === 'F') toggleFull();
      else if (k === '+' || k === '=') zoomBy(1);
      else if (k === '-') zoomBy(-1);
      else if (k === 'Escape' && full) toggleFull();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doc, step, go, total, toggleFull, zoomBy, full]);

  // swipe changes the page (only when not zoomed in, so a zoomed page can be moved around)
  const onTouchStart = (e) => {
    touch.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
  };
  const onTouchEnd = (e) => {
    const from = touch.current;
    touch.current = null;
    if (!from || zoom > 1) return;
    const dx = e.changedTouches[0].clientX - from.x;
    const dy = e.changedTouches[0].clientY - from.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
  };

  const picker = (label) => (
    <label className="adm-btn tch-pick">
      <Icon name="upload" size={16} /> {label}
      <input
        type="file"
        multiple
        accept="application/pdf,.pdf,.pptx,.ppt,application/vnd.openxmlformats-officedocument.presentationml.presentation"
        onChange={(e) => {
          if (e.target.files.length) take(e.target.files);
          e.target.value = '';
        }}
      />
    </label>
  );
  // drop a file anywhere on this page (and the browser must not leave the page to show it)
  const takeRef = useRef(take);
  takeRef.current = take;
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
    const on = (type, fn) => {
      const h = (e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        fn(e);
      };
      window.addEventListener(type, h);
      return () => window.removeEventListener(type, h);
    };
    const offs = [
      on('dragenter', () => { depth += 1; setDragging(true); }),
      on('dragover', () => {}),
      on('dragleave', () => { depth -= 1; if (depth <= 0) setDragging(false); }),
      on('drop', (e) => {
        depth = 0;
        setDragging(false);
        if (e.dataTransfer.files.length) takeRef.current(e.dataTransfer.files);
      }),
    ];
    return () => offs.forEach((off) => off());
  }, []);

  return (
    <>
      {!doc ? (
        <div className="adm-card tch-empty">
          <Icon name="book" size={34} />
          <h3>{busy ? 'Opening…' : 'Open a PDF or PPT to teach'}</h3>
          <p className="adm-muted">Choose a file or drop it anywhere on this page. It stays on this device and is not uploaded.</p>
          {!busy && picker('Choose file')}
          {error && <p className="tch-error">{error}</p>}
        </div>
      ) : (
      <div
        ref={root}
        className={`tch ${full ? 'is-full' : ''} ${full && idle ? 'is-idle' : ''}`}
        onMouseMove={full ? wake : undefined}
        onTouchStart={full ? wake : undefined}
      >
        {/* a clicked button does not keep the keyboard, so Space and Enter go on changing pages */}
        <div className="tch-bar" onMouseDown={(e) => e.target.closest('button') && e.preventDefault()}>
          <span className="tch-name" title={name}>{busy ? 'Opening…' : error || name}</span>
          <div className="tch-group">
            <button type="button" className="tch-btn" onClick={() => step(-1)} disabled={page <= 1} aria-label="Previous page">
              <Icon name="arrow" size={18} className="tch-flip" />
            </button>
            <form
              className="tch-page"
              onSubmit={(e) => {
                e.preventDefault();
                go(typed);
                setTyped(String(Math.min(Math.max(1, Number(typed) || page), total)));
                e.currentTarget.querySelector('input').blur();
              }}
            >
              <input value={typed} inputMode="numeric" aria-label="Page number" onChange={(e) => setTyped(e.target.value.replace(/\D/g, ''))} onFocus={(e) => e.target.select()} onBlur={() => setTyped(String(page))} />
              <span>/ {total}</span>
            </form>
            <button type="button" className="tch-btn" onClick={() => step(1)} disabled={page >= total} aria-label="Next page">
              <Icon name="arrow" size={18} />
            </button>
          </div>
          <div className="tch-group">
            <button type="button" className="tch-btn" onClick={() => zoomBy(-1)} disabled={zoom === ZOOMS[0]} aria-label="Zoom out">−</button>
            <span className="tch-zoom">{Math.round(zoom * 100)}%</span>
            <button type="button" className="tch-btn" onClick={() => zoomBy(1)} disabled={zoom === ZOOMS[ZOOMS.length - 1]} aria-label="Zoom in">+</button>
            <button type="button" className="tch-btn tch-wide" onClick={toggleFull}>{full ? 'Exit' : 'Full screen'}</button>
            {!full && picker('Change file')}
          </div>
        </div>
        <div ref={stage} className={`tch-stage ${zoom > 1 ? 'is-zoomed' : ''}`} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          {doc.kind === 'pdf' ? <canvas ref={canvas} /> : <div ref={slide} className="tch-slide" />}
        </div>
      </div>
      )}

      {(doc || history.length > 0 || note) && (
        <div className="adm-card tch-history">
          <h3>History</h3>
          {note && <p className="tch-error">{note}</p>}
          <ul>
            <li className="tch-add">
              <label>
                <Icon name="plus" size={26} />
                <b>Add files</b>
                <small>Drag and drop here, or click</small>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.pptx,.ppt"
                  onChange={(e) => {
                    if (e.target.files.length) take(e.target.files);
                    e.target.value = '';
                  }}
                />
              </label>
            </li>
            {history.map((item) => (
              <li key={item.key} className={item.name === name && doc ? 'is-open' : ''}>
                <button type="button" className="tch-item" onClick={() => open(new File([item.blob], item.name))}>
                  <TeachingThumb item={item} />
                  <b title={item.name}>{item.name}</b>
                  <small>
                    {new Date(item.opened).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} · {sizeText(item.size)}
                  </small>
                </button>
                <button type="button" className="tch-btn tch-del" aria-label={`Delete ${item.name}`} title="Delete" onClick={() => forget(item)}>
                  <Icon name="trash" size={16} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {dragging && <div className="tch-drop">Drop PDF or PPT to open</div>}
    </>
  );
}
