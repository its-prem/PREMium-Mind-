/**
 * Teaching: open a PDF or PowerPoint (.pptx) from this device and show it one page at a time (for a class, a projector or screen share).
 * Files can be dropped anywhere on the page. What is opened or dropped is listed in the history, kept on this device
 * until deleted, together with what was written on it. Nothing is uploaded.
 * Export saves the written pages and white boards as one PDF (for a .pptx: the white boards only).
 * A .pptx is drawn by the pptx-preview library: no animations, and some fonts can differ from PowerPoint.
 * Keys: arrows / PageUp / PageDown / Space / Enter / Backspace change the page, Home / End jump, F is full screen,
 * + and - zoom, 0 resets. Zoom also with Ctrl+wheel, pinch or double click; a zoomed page is dragged around.
 * P pen, T neat handwriting, L laser, E eraser, V back to normal, C wipes the page, Ctrl+Z undoes. Right click (long press) shows the
 * tools, also in full screen.
 * A adds a board next to the page (drag the line between them to size them), A again removes it. Its paper can be white,
 * cream, black or green (the choice is remembered) and goes on to the right and downwards as far as you move it.
 * A zoomed page is moved with the arrow keys, the wheel, two fingers or by dragging (middle button with any tool).
 * In full screen only the page is seen: Esc or F leaves it (on a phone: swipe down, or the back button).
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { loadPdfJs, PDF_FONTS } from '../../lib/pdfViewer';
import { fileKey, listFiles, loadInk, removeFile, saveFile, saveInk } from '../../lib/teachingStore';
import { picturesToPdf } from '../../lib/teachingPdf';
import Icon from '../Icon';
import { useUi } from '../ui';
import '../admin-pro.css';
import TeachingThumb from './TeachingThumb';
import TeachingInk, { clearInk, inkFont, newInk, paintInk, undoInk } from './TeachingInk';
import TeachingBoard, { inkReach } from './TeachingBoard';
import TeachingPdfPage from './TeachingPdfPage';

const ZOOMS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
const clampZoom = (z) => Math.min(ZOOMS[ZOOMS.length - 1], Math.max(ZOOMS[0], Math.round(z * 100) / 100));
const SLIDE_W = 960; // slides are drawn at this width, then scaled to the screen
const PENS = ['#e11d48', '#2563eb', '#16a34a', '#111111'];
// the board's paper; on the dark ones the pens write in their light shades (black writes white)
const PAPERS = [
  { id: 'white', label: 'White', bg: '#ffffff', rule: '#e4e4e7' },
  { id: 'cream', label: 'Cream', bg: '#fff7dc', rule: '#e7dcb4' },
  { id: 'black', label: 'Black', bg: '#18181b', rule: '#3f3f46', dark: true },
  { id: 'green', label: 'Green', bg: '#14412c', rule: '#2f6148', dark: true },
];
const CHALK = { '#111111': '#ffffff', '#e11d48': '#fb7185', '#2563eb': '#7dd3fc', '#16a34a': '#86efac' };
const savedPaper = () => {
  try {
    return localStorage.getItem('pm_teach_paper');
  } catch {
    return null;
  }
};
const TOOLS = [['move', 'hand', 'Normal (V)'], ['pen', 'edit', 'Pen (P)'], ['write', 'text', 'Neat handwriting (T)'], ['laser', 'laser', 'Laser (L)'], ['eraser', 'eraser', 'Eraser (E)']];
const CAN_OPEN = /\.(pdf|pptx)$/i;
const EXPORT_W = 1800; // pixels across an exported page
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
  const [tool, setTool] = useState('move');
  const [color, setColor] = useState(PENS[0]);
  const [inked, setInked] = useState(0); // redraws after undo / wipe
  const [lang, setLang] = useState('en'); // language of the handwriting
  const [menu, setMenu] = useState(null); // the tools at the pointer: { x, y }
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
  const slide = useRef(null);
  const touch = useRef(null);
  const hideTimer = useRef(0);
  const pinch = useRef(null);
  const anchor = useRef(null); // the spot that must stay in place while the size changes
  const zoomNow = useRef(1);
  const split = useRef(null);
  const [side, setSide] = useState('page'); // where undo, wipe and zoom go: the page or the board touched last
  const paper = useRef(null); // the board's scrolling part
  const [boardZoom, setBoardZoom] = useState(1);
  const [paperId, setPaperId] = useState(savedPaper);
  const sheetColor = PAPERS.find((p) => p.id === paperId) || PAPERS[0];
  const chalk = sheetColor.dark ? CHALK : undefined;
  const pickPaper = (id) => {
    setPaperId(id);
    setBoard(true);
    try {
      localStorage.setItem('pm_teach_paper', id);
    } catch {
      /* private mode: the choice lasts until the page is closed */
    }
  };
  const [pdfSize, setPdfSize] = useState(null); // the current PDF page, in points
  const [, setChanged] = useState(0); // writing changed: the board may have to grow
  const [exporting, setExporting] = useState(false);
  const [board, setBoard] = useState(false); // the white board next to the page
  const [share, setShare] = useState(0.5); // how much of the room the page keeps beside the board
  zoomNow.current = zoom;
  const onBoard = board && side === 'board';
  const pageSize = doc?.kind === 'pptx' ? { w: SLIDE_W * 0.75, h: doc.height * 0.75 } : pdfSize;
  const opening = useRef(0); // only the newest chosen file may finish opening
  const total = doc?.numPages || 0;

  const go = useCallback((n) => setPage((cur) => Math.min(Math.max(1, Number(n) || cur), total || 1)), [total]);
  const step = useCallback((d) => setPage((cur) => Math.min(Math.max(1, cur + d), total || 1)), [total]);
  // zoom to a value, keeping the spot at (x, y) of the screen where it is (the middle when not given)
  const zoomTo = useCallback((value, x, y) => {
    const next = clampZoom(value);
    const el = stage.current;
    if (!el || next === zoomNow.current) return;
    const r = el.getBoundingClientRect();
    const ax = x === undefined ? r.width / 2 : x - r.left;
    const ay = y === undefined ? r.height / 2 : y - r.top;
    anchor.current = { fx: (el.scrollLeft + ax) / el.scrollWidth, fy: (el.scrollTop + ay) / el.scrollHeight, ax, ay };
    zoomNow.current = next;
    setZoom(next);
  }, []);
  const zoomBy = useCallback((d) => {
    const z = zoomNow.current;
    const next = d > 0 ? ZOOMS.find((v) => v > z + 0.001) : [...ZOOMS].reverse().find((v) => v < z - 0.001);
    if (next) zoomTo(next);
  }, [zoomTo]);
  const settle = useCallback(() => {
    const el = stage.current;
    const a = anchor.current;
    if (!el || !a) return;
    anchor.current = null;
    el.scrollLeft = a.fx * el.scrollWidth - a.ax;
    el.scrollTop = a.fy * el.scrollHeight - a.ay;
  }, []);

  const zoomBoard = useCallback((v) => setBoardZoom(clampZoom(v)), []);
  const zoomShown = onBoard ? boardZoom : zoom;
  const zoomStep = (d) => {
    if (!onBoard) return zoomBy(d);
    const next = d > 0 ? ZOOMS.find((v) => v > boardZoom + 0.001) : [...ZOOMS].reverse().find((v) => v < boardZoom - 0.001);
    if (next) setBoardZoom(next);
  };
  // saved for the file the writing belongs to, even when another one is open by now
  const keeper = (d) => () => {
    setChanged((n) => n + 1);
    saveInk(d.key, d.ink.lines, d.board.lines).catch(() => setNote('The writing could not be saved (storage may be full).'));
  };
  const changed = () => keeper(doc)();
  const undo = () => {
    undoInk(onBoard ? doc.board : doc.ink, page);
    setInked((n) => n + 1);
    changed();
  };
  const wipe = () => {
    clearInk(onBoard ? doc.board : doc.ink, page);
    setInked((n) => n + 1);
    changed();
  };

  // every page that was written on, each followed by its white board (cut into pages), as one PDF file
  const exportPdf = async () => {
    const numbers = [...new Set([...Object.keys(doc.ink.lines), ...Object.keys(doc.board.lines)].map(Number))]
      .filter((n) => (doc.kind === 'pdf' && doc.ink.lines[n]?.length) || doc.board.lines[n]?.length)
      .sort((a, b) => a - b);
    if (!numbers.length) {
      setError(doc.kind === 'pdf' ? 'Nothing is written yet.' : 'For a PPT, only the white board (A) can be exported, and it is empty.');
      return;
    }
    setExporting(true);
    setError('');
    try {
      const out = [];
      const sheet = document.createElement('canvas');
      const ctx = sheet.getContext('2d');
      const blank = (w, h, bg = '#ffffff') => {
        sheet.width = w;
        sheet.height = h;
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);
      };
      const snap = async (size) => {
        const blob = await new Promise((done) => sheet.toBlob(done, 'image/jpeg', 0.93));
        out.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), px: sheet.width, py: sheet.height, ...size });
      };
      for (const n of numbers) {
        const pg = doc.kind === 'pdf' ? await doc.pdf.getPage(n) : null;
        const base = pg ? pg.getViewport({ scale: 1 }) : { width: SLIDE_W * 0.75, height: doc.height * 0.75 };
        const size = { w: base.width, h: base.height };
        const h = Math.round((EXPORT_W * size.h) / size.w);
        const onPage = doc.ink.lines[n] || [];
        const onPaper = doc.board.lines[n] || [];
        await inkFont([...onPage, ...onPaper]);
        if (pg) {
          blank(EXPORT_W, h);
          await pg.render({ canvasContext: ctx, viewport: pg.getViewport({ scale: EXPORT_W / size.w }) }).promise;
          paintInk(ctx, onPage, EXPORT_W, h);
          await snap(size);
        }
        // the board, cut into pieces of a page each: left to right, then downwards; empty pieces are left out
        const reach = inkReach(onPaper);
        for (let row = 0; onPaper.length && row <= Math.floor(reach.low); row += 1) {
          for (let col = 0; col <= Math.floor(reach.right); col += 1) {
            const inside = onPaper.filter((l) => {
              const r = inkReach([l]);
              const left = l.text ? l.x : Math.min(...l.points.map((p) => p.x));
              const top = l.text ? l.y - (l.size * size.w) / size.h : Math.min(...l.points.map((p) => p.y));
              return left < col + 1 && r.right >= col && top < row + 1 && r.low >= row;
            });
            if (!inside.length) continue;
            blank(EXPORT_W, h, sheetColor.bg);
            ctx.translate(-col * EXPORT_W, -row * h);
            paintInk(ctx, inside, EXPORT_W, h, chalk);
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            await snap(size);
          }
        }
      }
      const url = URL.createObjectURL(picturesToPdf(out));
      Object.assign(document.createElement('a'), { href: url, download: `${name.replace(/\.(pdf|pptx)$/i, '')} - notes.pdf` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      setError('Could not make the PDF.');
    } finally {
      setExporting(false);
    }
  };

  useEffect(() => setTyped(String(page)), [page]);
  useEffect(() => { paper.current?.scrollTo(0, 0); }, [page, doc]);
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
      next.ink = newInk();
      next.board = newInk();
      next.key = fileKey(file);
      const saved = await loadInk(next.key).catch(() => null);
      if (turn !== opening.current) return next.destroy();
      next.ink.lines = saved?.page || {};
      next.board.lines = saved?.board || {};
      setBoardZoom(1);
      setSide('page');
      setPdfSize(null);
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
    settle();
    if (doc.shown === page) return;
    try {
      doc.viewer.renderSingleSlide(page - 1);
      doc.shown = page;
      setError('');
    } catch {
      setError('Could not show this slide.');
    }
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
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.altKey) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo();
        return;
      }
      if (e.ctrlKey || e.metaKey) return;
      if (e.key.toLowerCase() === 'a') {
        e.preventDefault();
        if (!e.repeat) setBoard((b) => !b);
        return;
      }
      const picked = { v: 'move', p: 'pen', t: 'write', l: 'laser', e: 'eraser' }[e.key.toLowerCase()];
      if (picked || e.key.toLowerCase() === 'c' || (e.key === 'Escape' && menu)) {
        e.preventDefault();
        setMenu(null);
        if (picked) setTool(picked);
        else if (e.key !== 'Escape') wipe();
        return;
      }
      if ((e.key === ' ' || e.key === 'Enter') && /^(BUTTON|A)$/.test(e.target.tagName)) return; // presses that button
      const k = e.key;
      // a zoomed page: the arrows move over it, and change the page only when there is nothing more that way
      const move = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[k];
      // on the board they move its paper
      const el = onBoard ? paper.current : stage.current;
      if (move && (onBoard ? move[1] || boardZoom > 1 : zoom > 1) && el) {
        const before = [el.scrollLeft, el.scrollTop];
        el.scrollBy(move[0] * el.clientWidth * 0.2, move[1] * el.clientHeight * 0.2);
        if (move[1] || el.scrollLeft !== before[0]) {
          e.preventDefault();
          return;
        }
      }
      if (k === 'ArrowRight' || k === 'ArrowDown' || k === 'PageDown' || k === ' ' || k === 'Enter') step(1);
      else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp' || k === 'Backspace') step(-1);
      else if (k === 'Home') go(1);
      else if (k === 'End') go(total);
      else if (k === 'f' || k === 'F') toggleFull();
      else if (k === '+' || k === '=') zoomStep(1);
      else if (k === '-') zoomStep(-1);
      else if (k === '0') (onBoard ? setBoardZoom : zoomTo)(1);
      else if (k === 'Escape' && full) toggleFull();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doc, step, go, total, toggleFull, zoomBy, zoomTo, full, page, menu, zoom, board, side, boardZoom]);

  // Ctrl + wheel (and a laptop's pinch) zooms at the pointer instead of zooming the whole website
  useEffect(() => {
    const el = stage.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoomTo(zoomNow.current * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) / 300), e.clientX, e.clientY);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [doc, zoomTo]);

  // a zoomed page is dragged around with the mouse
  const onMouseDown = (e) => {
    const el = stage.current;
    if (zoom <= 1 || !(e.button === 1 || (e.button === 0 && tool === 'move'))) return;
    e.preventDefault();
    const from = { x: e.clientX + el.scrollLeft, y: e.clientY + el.scrollTop };
    const move = (ev) => el.scrollTo(from.x - ev.clientX, from.y - ev.clientY);
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  // two fingers zoom; one finger swipes to the next page (not while zoomed, so the page can be moved)
  const spread = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  const onTouchStart = (e) => {
    const t = e.touches;
    pinch.current = t.length === 2 ? { dist: spread(t), zoom, x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 } : null;
    touch.current = t.length === 1 && tool === 'move' ? { x: t[0].clientX, y: t[0].clientY } : null;
  };
  const onTouchMove = (e) => {
    const t = e.touches;
    if (!pinch.current || t.length !== 2) return;
    const p = pinch.current;
    const x = (t[0].clientX + t[1].clientX) / 2;
    const y = (t[0].clientY + t[1].clientY) / 2;
    stage.current.scrollBy(p.x - x, p.y - y); // two fingers also move a zoomed page
    p.x = x;
    p.y = y;
    const next = (p.zoom * spread(t)) / p.dist;
    if (Math.abs(next - zoomNow.current) > 0.01) zoomTo(next, x, y);
  };
  const onTouchEnd = (e) => {
    const from = touch.current;
    touch.current = null;
    pinch.current = null;
    if (!from || zoom > 1) return;
    const dx = e.changedTouches[0].clientX - from.x;
    const dy = e.changedTouches[0].clientY - from.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
    else if (full && dy > 90 && dy > Math.abs(dx) * 1.5) toggleFull();
  };

  // the line between the page and the board is dragged to size them
  const dragDivider = (e) => {
    e.preventDefault();
    const move = (ev) => {
      const r = split.current.getBoundingClientRect();
      const tallScreen = getComputedStyle(split.current).flexDirection === 'column';
      const at = tallScreen ? (ev.clientY - r.top) / r.height : (ev.clientX - r.left) / r.width;
      setShare(Math.min(0.85, Math.max(0.15, at)));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  const openMenu = (e) => {
    e.preventDefault();
    setMenu({ x: Math.min(e.clientX, window.innerWidth - 230), y: Math.min(e.clientY, window.innerHeight - 190) });
  };

  const tools = (
    <>
      {TOOLS.map(([id, icon, label]) => (
        <button key={id} type="button" className={`tch-btn ${tool === id ? 'is-on' : ''}`} aria-label={label} title={label} aria-pressed={tool === id} onClick={() => { setTool(id); setMenu(null); }}>
          <Icon name={icon} size={17} />
        </button>
      ))}
      {PENS.map((c) => (
        <button key={c} type="button" className={`tch-color ${(tool === 'pen' || tool === 'write') && color === c ? 'is-on' : ''}`} style={{ '--ink': c }} aria-label={`Pen colour ${c}`} onClick={() => { setColor(c); if (tool !== 'write') setTool('pen'); setMenu(null); }} />
      ))}
      <button type="button" className="tch-btn tch-wide" aria-label="Language of the handwriting" title="Language of the handwriting" onClick={() => { setLang((l) => (l === 'en' ? 'hi' : 'en')); setTool('write'); setMenu(null); }}>
        {lang === 'en' ? 'EN' : 'हिं'}
      </button>
      <button type="button" className={`tch-btn ${board ? 'is-on' : ''}`} aria-label="White board (A)" title="White board (A)" aria-pressed={board} onClick={() => { setBoard((b) => !b); setMenu(null); }}>
        <Icon name="board" size={17} />
      </button>
      {PAPERS.map((p) => (
        <button key={p.id} type="button" className={`tch-sheet-color ${sheetColor.id === p.id ? 'is-on' : ''}`} style={{ '--sheet': p.bg }} aria-label={`${p.label} board`} title={`${p.label} board`} aria-pressed={sheetColor.id === p.id} onClick={() => { pickPaper(p.id); setMenu(null); }} />
      ))}
      <button type="button" className="tch-btn" aria-label="Undo (Ctrl+Z)" title="Undo (Ctrl+Z)" onClick={() => { undo(); setMenu(null); }}>↶</button>
      <button type="button" className="tch-btn" aria-label="Wipe this page (C)" title="Wipe this page (C)" onClick={() => { wipe(); setMenu(null); }}>
        <Icon name="trash" size={16} />
      </button>
      <button type="button" className="tch-btn tch-wide" title="Save the writing as a PDF file" disabled={exporting} onClick={() => { setMenu(null); exportPdf(); }}>
        {exporting ? 'Saving…' : 'Export PDF'}
      </button>
    </>
  );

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
            {tools}
        </div>
        <div className="tch-group">
          <button type="button" className="tch-btn" onClick={() => zoomStep(-1)} disabled={zoomShown === ZOOMS[0]} aria-label="Zoom out">−</button>
            <span className="tch-zoom">{Math.round(zoomShown * 100)}%</span>
            <button type="button" className="tch-btn" onClick={() => zoomStep(1)} disabled={zoomShown === ZOOMS[ZOOMS.length - 1]} aria-label="Zoom in">+</button>
            <button type="button" className="tch-btn tch-wide" onClick={toggleFull}>{full ? 'Exit' : 'Full screen'}</button>
            {!full && picker('Change file')}
          </div>
        </div>
        <div ref={split} className="tch-split">
          <div ref={stage} className={`tch-stage ${zoom > 1 ? 'is-zoomed' : ''}`} onMouseDown={onMouseDown} onDoubleClick={(e) => tool === 'move' && zoomTo(zoom > 1 ? 1 : 2, e.clientX, e.clientY)} onPointerDown={() => { setSide('page'); setMenu(null); }} onContextMenu={openMenu} style={board ? { flex: `${share} 1 0` } : undefined} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
            <div className="tch-sheet">
              {doc.kind === 'pdf' ? (
                <TeachingPdfPage key={doc.key} pdf={doc.pdf} page={page} box={box} zoom={zoom} full={full} onSize={setPdfSize} onSized={settle} onError={setError} />
              ) : (
                <div ref={slide} className="tch-slide" />
              )}
              <TeachingInk book={doc.ink} page={page} tool={tool} color={color} version={inked} lang={lang} onProblem={setError} onChange={keeper(doc)} />
            </div>
          </div>
          {board && (
            <>
              <div className="tch-divider" role="separator" aria-label="Drag to size the page and the board" onPointerDown={dragDivider} />
              <TeachingBoard
                size={pageSize}
                zoom={boardZoom}
                page={page}
                color={sheetColor}
                onZoom={zoomBoard}
                gap={full ? 0 : 24}
                lines={doc.board.lines[page] || []}
                tool={tool}
                style={{ flex: `${1 - share} 1 0` }}
                scroller={paper}
                onActive={() => { setSide('board'); setMenu(null); }}
                onMenu={openMenu}
              >
                <TeachingInk shades={chalk} ratio={pageSize ? pageSize.h / pageSize.w : 1} book={doc.board} page={page} tool={tool} color={color} version={inked} lang={lang} onProblem={setError} onChange={keeper(doc)} />
              </TeachingBoard>
            </>
          )}
        </div>
        {menu && (
          <div className="tch-menu" style={{ left: Math.max(8, menu.x), top: Math.max(8, menu.y) }} onMouseDown={(e) => e.preventDefault()}>
            {tools}
          </div>
        )}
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
