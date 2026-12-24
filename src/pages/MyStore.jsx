/**
 * My Store (/my-store): the student's own PDFs, presentations (.pptx) and photos in folders, and a notepad.
 * Everything stays on this device (see lib/myStore.js); PDFs open inside the app.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState, useLayoutEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { goBackOrHome } from '../lib/goBack';
import { getStoredEmail } from '../lib/session';
import { saveFile } from '../lib/saveFile';
import { sanitizeNoteHtml, htmlFromText } from '../lib/noteHtml';
import { makeNotePdf } from '../lib/notePdf';
import { askLock, isUnlocked, lockAvailable, lockEnabled, lockSupported, relock, setLockEnabled } from '../lib/myStoreLock';
import {
  ROOT_ID,
  addFile,
  createFolder,
  createNote,
  deleteItem,
  folderChoices,
  getBlob,
  keepMyStore,
  makeThumb,
  reorderItems,
  listAll,
  listFolder,
  listNotes,
  moveItem,
  myStoreSupported,
  renameItem,
  saveNote,
  setThumb,
} from '../lib/myStore';
import { sendTo } from '../tools/handoff';
import { isSlides as isPpt, PPTX_MIME } from '../lib/slides';
import { listenForOpened, openedByApp } from '../lib/openedFile';
import PdfViewer from '../tools/PdfViewer'; // the full screen viewer of the Free Tools, for PDFs and photos
import './Tools.css'; // the same page header and buttons as the Free Tools
import './MyStore.css';

const MAX_FILE = 80 * 1024 * 1024; // one file bigger than this is refused (keeps the phone's storage healthy)

const fmtSize = (n) => {
  const b = Number(n) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${Math.round(b / 1024)} KB`;
  return `${(b / 1024 / 1024).toFixed(b < 10 * 1024 * 1024 ? 1 : 0)} MB`;
};
const fmtStamp = (t) => {
  const d = new Date(t);
  return `${d.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })}, ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
};
const fmtDate = (t) => new Date(t).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
const tintOf = (id) => {
  let h = 0;
  for (let i = 0; i < String(id).length; i++) h = (h * 31 + String(id).charCodeAt(i)) % 6;
  return h;
};
const rel = (t) => {
  const days = Math.floor((Date.now() - t) / 86400000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return fmtDate(t);
};
const wordCount = (text) => (String(text || '').trim() ? String(text).trim().split(/\s+/).length : 0);

/** the phone's share sheet for text; if the device has none, the text is copied. Returns a short message ('' = nothing to say). */
async function shareText(title, body) {
  if (!body) return '';
  if (navigator.share) {
    try {
      await navigator.share({ title: title || 'Note', text: body });
      return '';
    } catch (e) {
      if (e?.name === 'AbortError') return '';
    }
  }
  try {
    await navigator.clipboard.writeText(body);
    return 'Note copied. Paste it anywhere.';
  } catch {
    return 'Could not share the note on this device.';
  }
}
const noteBody = (n) => `${String(n.name || '').trim() && n.name !== 'Untitled' ? `${n.name.trim()}\n\n` : ''}${n.text || ''}`.trim();
const pdfName = (name) => String(name || 'Note').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Note';

/** shares a file through the phone's share sheet; when that is not possible it is saved to Downloads. Returns a message to show ('' = nothing to say). */
async function shareOrSave(blob, name, mime) {
  const file = new File([blob], name, { type: mime });
  // the app (newer versions): its own share sheet through the native bridge
  const saver = window.AndroidPdfSaver;
  if (saver && typeof saver.shareBegin === 'function') {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    saver.shareBegin(name, mime);
    const chunk = 96 * 1024;
    for (let i = 0; i < bytes.length; i += chunk) {
      let bin = '';
      const part = bytes.subarray(i, Math.min(i + chunk, bytes.length));
      for (let j = 0; j < part.length; j += 0x8000) bin += String.fromCharCode.apply(null, part.subarray(j, j + 0x8000));
      saver.shareAppend(btoa(bin));
      if (i > 0 && i % (chunk * 8) === 0) await new Promise((r) => setTimeout(r, 0)); // eslint-disable-line no-await-in-loop
    }
    saver.shareFinish();
    return '';
  }
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return '';
    } catch (e) {
      if (e?.name === 'AbortError') return ''; // the student closed the share sheet
    }
  }
  await saveFile(await blob.arrayBuffer(), name, mime);
  return 'Sharing is not available here yet, so the file was saved to Downloads. Share it from there.';
}
const isPdf = (it) => it.mime === 'application/pdf' || /\.pdf$/i.test(it.name);
const isImage = (it) => /^image\//.test(it.mime) || /\.(png|jpe?g|webp|gif)$/i.test(it.name);

const extOf = (it) => (isPpt(it) ? 'PPT' : (/\.([a-z0-9]{2,4})$/i.exec(it.name)?.[1] || (isPdf(it) ? 'pdf' : 'photo')).toUpperCase());
const mimeOf = (it) => (isPdf(it) ? 'application/pdf' : isPpt(it) ? PPTX_MIME : it.mime || 'image/jpeg');
// a renamed file may have lost its ending; other apps need it to open the copy
const outName = (it) => (isPdf(it) && !/\.pdf$/i.test(it.name) ? `${it.name}.pdf` : isPpt(it) && !/\.pptx$/i.test(it.name) ? `${it.name}.pptx` : it.name);
const OLD_PPT = 'Old .ppt files cannot be opened. Save it as .pptx or PDF in PowerPoint and add that.';
const kindOf = (it) => (it.type === 'folder' ? 'folder' : isPdf(it) ? 'pdf' : isPpt(it) ? 'ppt' : 'img');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const KINDS = [['all', 'All'], ['folder', 'Folders'], ['pdf', 'PDFs'], ['ppt', 'PPTs'], ['img', 'Photos']];
// a saved file can go straight into one of the Free Tools
const PDF_TOOLS = [['compress', 'Compress'], ['split', 'Split'], ['merge', 'Merge'], ['watermark', 'Watermark']];
const IMG_TOOLS = [['image', 'Resize'], ['img2pdf', 'Make a PDF']];

/** what an item looks like: a drawn folder, or the first page / the photo with its type on it */
function Picture({ it }) {
  const pic = it.thumb && it.thumb !== '-' ? it.thumb : '';
  return (
    <span className={`mys-ico is-${kindOf(it)} ${pic ? 'has-thumb' : ''}`}>
      {it.type === 'folder' ? (
        <svg viewBox="0 0 64 54" aria-hidden="true">
          <path d="M4 11a6 6 0 0 1 6-6h13c2 0 3.500.8 4.800 2.200L32 12h22a6 6 0 0 1 6 6v10H4z" fill="#d98207" />
          <path d="M4 22a5 5 0 0 1 5-5h46a5 5 0 0 1 5 5v21a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6z" fill="#fbbf24" />
          <path d="M9 18.500h46" stroke="#fde68a" strokeWidth="2" strokeLinecap="round" />
        </svg>
      ) : pic ? (
        <img src={pic} alt="" loading="lazy" draggable="false" />
      ) : isPpt(it) ? (
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <path d="M6 9h36M9 9v22a2 2 0 0 0 2 2h26a2 2 0 0 0 2-2V9M24 33v5M17 42l7-5 7 5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M17 26v-5M24 26V16M31 26v-8" fill="none" stroke="currentColor" strokeWidth="3.500" strokeLinecap="round" />
        </svg>
      ) : (
        <ion-icon name={isPdf(it) ? 'document-text-outline' : 'image-outline'}></ion-icon>
      )}
      {it.type !== 'folder' && <i className="mys-ext">{extOf(it)}</i>}
    </span>
  );
}

/** a small bottom sheet; item: shows its picture and details next to the title */
function Sheet({ title, sub, item, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="mys-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="mys-sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="mys-sheet-head">
          {item && <Picture it={item} />}
          <div>
            <h2>{title}</h2>
            {sub && <small>{sub}</small>}
          </div>
          <button type="button" className="mys-x" aria-label="Close" onClick={onClose}>
            <ion-icon name="close-outline"></ion-icon>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function NameSheet({ title, initial, button, onSave, onClose }) {
  const [text, setText] = useState(initial || '');
  const submit = (e) => {
    e.preventDefault();
    if (text.trim()) onSave(text.trim());
  };
  return (
    <Sheet title={title} onClose={onClose}>
      <form onSubmit={submit} className="mys-form">
        <input className="mys-input" value={text} onChange={(e) => setText(e.target.value)} maxLength={80} autoFocus onFocus={(e) => e.target.select()} />
        <button type="submit" className="tl-btn" disabled={!text.trim()}>
          {button}
        </button>
      </form>
    </Sheet>
  );
}

export default function MyStore() {
  const navigate = useNavigate();
  const email = getStoredEmail();
  const [tab, setTab] = useState('files');
  const [view, setViewState] = useState(() => {
    try {
      return localStorage.getItem('pm_mys_view') === 'grid' ? 'grid' : 'list';
    } catch {
      return 'list';
    }
  });
  const setView = (v) => {
    setViewState(v);
    try {
      localStorage.setItem('pm_mys_view', v);
    } catch {
      /* the choice just is not remembered */
    }
  };
  const [trail, setTrail] = useState([]); // folders we are inside: [{ id, name }]
  const here = trail.length ? trail[trail.length - 1].id : ROOT_ID;
  const [items, setItems] = useState([]);
  const [notes, setNotes] = useState([]);
  const [all, setAll] = useState([]); // everything saved, in every folder
  const [fileQ, setFileQ] = useState('');
  const [kind, setKind] = useState('all');
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState(null); // { error, text }
  const [sheet, setSheet] = useState(null); // { kind: 'folder' | 'rename' | 'menu' | 'move' | 'delete', item }
  const [viewing, setViewing] = useState(null); // the open file: { blob, item }; an item without id came from another app
  const closeViewer = useCallback(() => setViewing(null), []);
  const [openNote, setOpenNote] = useState(null); // the note being written
  const [noteQ, setNoteQ] = useState('');
  const fileInput = useRef(null);
  const supported = myStoreSupported();

  // screen lock (the phone's own), only in the newer app
  const canLock = lockSupported();
  const [lockOn, setLockOn] = useState(() => canLock && lockEnabled());
  const [locked, setLocked] = useState(() => canLock && lockEnabled() && !isUnlocked());
  const [asking, setAsking] = useState(false);
  const unlock = useCallback(async () => {
    setAsking(true);
    const ok = await askLock();
    setAsking(false);
    if (ok) setLocked(false);
  }, []);
  useEffect(() => {
    if (locked && !openedByApp()) unlock(); // a file from another app is shown first, My Store itself stays locked
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // coming back to the app after a while asks again
  useEffect(() => {
    if (!lockOn) return undefined;
    const onVis = () => {
      if (!document.hidden && !isUnlocked()) setLocked(true);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [lockOn]);
  const toggleLock = async () => {
    if (lockOn) {
      if (await askLock()) {
        setLockEnabled(false);
        setLockOn(false);
        flash('Screen lock is off.');
      }
      return;
    }
    if (!lockAvailable()) {
      flash('Set a screen lock (PIN, pattern or fingerprint) in your phone settings first.', true);
      return;
    }
    if (await askLock()) {
      setLockEnabled(true);
      setLockOn(true);
      flash('Screen lock is on. My Store will ask for it when you open it.');
    }
  };

  useEffect(() => {
    document.title = 'My Store | PREMium Mind';
    window.scrollTo(0, 0);
    keepMyStore();
  }, []);

  const flash = useCallback((text, error = false) => {
    setMsg({ text, error });
    window.clearTimeout(flash.t);
    flash.t = window.setTimeout(() => setMsg(null), 3500);
  }, []);

  const reload = useCallback(async () => {
    if (!supported) {
      setLoading(false);
      return;
    }
    try {
      const [list, ns, every] = await Promise.all([listFolder(here), listNotes(), listAll()]);
      setItems(list);
      setNotes(ns);
      setAll(every);
    } catch (e) {
      flash(e.message || 'Could not open My Store.', true);
    } finally {
      setLoading(false);
    }
  }, [here, supported, flash]);

  useEffect(() => {
    reload();
  }, [reload]);
  useEffect(() => {
    setFileQ('');
    setKind('all');
  }, [here]);

  // a file tapped in the phone's Files app, WhatsApp ... and opened with this app
  useEffect(() => {
    const stop = listenForOpened((file) => setViewing({ blob: file, item: { name: file.name, mime: file.type, size: file.size } }), (text) => flash(text, true));
    if (openedByApp()) window.history.replaceState(window.history.state, '', window.location.pathname);
    return stop;
  }, [flash]);
  const keepOpened = async () => {
    try {
      const item = await addFile(ROOT_ID, viewing.blob, viewing.item.name);
      setViewing((v) => v && { ...v, item });
      flash('Saved to My Store.');
      reload();
    } catch (e) {
      flash(e.message || 'Could not save the file.', true);
    }
  };

  // files saved before pictures existed (or whose picture failed once): make them now, one by one
  const making = useRef(new Set());
  useEffect(() => {
    const todo = items.filter((it) => it.type === 'file' && !it.thumb && !making.current.has(it.id));
    if (!todo.length) return undefined;
    let dead = false;
    (async () => {
      for (const it of todo) {
        making.current.add(it.id);
        try {
          const blob = await getBlob(it.id); // eslint-disable-line no-await-in-loop
          const thumb = blob ? await makeThumb(blob, it.name) : ''; // eslint-disable-line no-await-in-loop
          await setThumb(it.id, thumb); // eslint-disable-line no-await-in-loop
          if (dead) return;
          setItems((cur) => cur.map((x) => (x.id === it.id ? { ...x, thumb: thumb || '-' } : x)));
        } catch {
          /* leave it without a picture */
        }
      }
    })();
    return () => {
      dead = true;
    };
  }, [items]);

  const run = async (fn, okText) => {
    try {
      await fn();
      if (okText) flash(okText);
      await reload();
      return true;
    } catch (e) {
      flash(e.message || 'Something went wrong.', true);
      return false;
    }
  };

  const onPick = (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = '';
    addFiles(files);
  };

  const addFiles = async (files) => {
    if (!files.length || !supported) return;
    let ok = 0;
    for (const f of files) {
      if (/\.ppt$/i.test(f.name)) {
        flash(OLD_PPT, true);
        continue; // eslint-disable-line no-continue
      }
      if (!(isPpt(f) || f.type === 'application/pdf' || /^image\//.test(f.type) || /\.(pdf|png|jpe?g|webp|gif)$/i.test(f.name))) {
        flash(`${f.name} is not a PDF, a PPT or a photo.`, true);
        continue; // eslint-disable-line no-continue
      }
      if (f.size > MAX_FILE) {
        flash(`${f.name} is bigger than ${fmtSize(MAX_FILE)}.`, true);
        continue; // eslint-disable-line no-continue
      }
      try {
        await addFile(here, f, f.name); // eslint-disable-line no-await-in-loop
        ok += 1;
      } catch (err) {
        flash(err.message || 'Could not save the file.', true);
      }
    }
    if (ok) flash(ok === 1 ? 'Saved to My Store.' : `${ok} files saved to My Store.`);
    reload();
  };

  // ---- drop files from the computer onto the page to add them ----
  const [dropping, setDropping] = useState(false);
  const dropDepth = useRef(0);
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  const dropProps =
    tab === 'files'
      ? {
          onDragEnter: (e) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            dropDepth.current += 1;
            setDropping(true);
          },
          onDragOver: (e) => {
            if (hasFiles(e)) e.preventDefault();
          },
          onDragLeave: (e) => {
            if (!hasFiles(e)) return;
            dropDepth.current = Math.max(0, dropDepth.current - 1);
            if (!dropDepth.current) setDropping(false);
          },
          onDrop: (e) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            dropDepth.current = 0;
            setDropping(false);
            addFiles([...e.dataTransfer.files]);
          },
        }
      : {};

  // ---- press an item: hold it still to peek at it; slide it to a new place to change the order (remembered) ----
  const [dragId, setDragId] = useState(null);
  const [peek, setPeek] = useState(null); // { name, src }
  const itemsRef = useRef(items);
  itemsRef.current = items;
  useEffect(() => {
    if (!peek) return undefined;
    const onKey = (e) => e.key === 'Escape' && setPeek(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [peek]);
  const showPeek = async (it) => {
    if (it.type !== 'file') return;
    setPeek({ name: it.name, src: it.thumb && it.thumb !== '-' ? it.thumb : '', loading: true, id: it.id, at: Date.now() });
    try {
      const blob = await getBlob(it.id);
      const src = blob ? await makeThumb(blob, it.name, 640) : '';
      setPeek((p) => (p && p.id === it.id ? { ...p, src: src || p.src, loading: false } : p));
    } catch {
      setPeek((p) => (p && p.id === it.id ? { ...p, loading: false } : p));
    }
  };
  // The item being slid follows the finger; the others glide (slowly and smoothly) into their new places.
  const listRef = useRef(null);
  const flipFrom = useRef(null); // where every item was just before the order changed
  const dragRef = useRef(null); // { id, gx, gy, px, py }
  const GLIDE = 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)';
  const listEls = () => [...(listRef.current?.querySelectorAll('[data-mys-id]') || [])];
  const placeDragged = () => {
    const d = dragRef.current;
    const el = d && listRef.current?.querySelector(`[data-mys-id="${d.id}"]`);
    if (!el) return;
    el.style.transition = 'none';
    el.style.transform = '';
    const r = el.getBoundingClientRect(); // where its slot is now
    el.style.transform = `translate(${d.px - d.gx - r.left}px, ${d.py - d.gy - r.top}px) scale(1.04)`;
  };
  useLayoutEffect(() => {
    const from = flipFrom.current;
    if (!from) return;
    flipFrom.current = null;
    listEls().forEach((el) => {
      const id = el.getAttribute('data-mys-id');
      if (id === dragRef.current?.id) return;
      const o = from.get(id);
      if (!o) return;
      el.style.transition = 'none';
      el.style.transform = '';
      const n = el.getBoundingClientRect();
      const dx = o.left - n.left;
      const dy = o.top - n.top;
      if (!dx && !dy) return;
      el.style.transform = `translate(${dx}px, ${dy}px)`;
      el.getBoundingClientRect(); // makes the browser take this start position
      el.style.transition = GLIDE;
      el.style.transform = '';
      window.setTimeout(() => {
        el.style.transition = '';
      }, 460);
    });
    placeDragged();
  }, [items]); // eslint-disable-line react-hooks/exhaustive-deps

  const startPress = (e, it) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (e.target.closest?.('.mys-dots')) return;
    const touch = e.pointerType === 'touch' || e.pointerType === 'pen';
    // pressing the picture of a file shows its preview; pressing anywhere else on the item (and sliding) moves it
    const onPicture = it.type === 'file' && !!e.target.closest?.('.mys-ico');
    const sx = e.clientX;
    const sy = e.clientY;
    const slot = e.currentTarget.getBoundingClientRect();
    let held = false;
    let active = false;
    let moved = false;
    let ended = false;
    let peekOpen = false; // the preview is up: it stays up wherever the finger goes, until the blurred area is tapped
    let timer = 0;
    let liftTimer = 0; // (not used any more; kept so cleanup stays simple)
    let lastSwap = 0;
    const stopScroll = (ev) => {
      if ((held || active) && ev.cancelable) ev.preventDefault();
      if ((held || active) && ev.touches?.[0]) move(ev.touches[0]);
    };
    const beginDrag = () => {
      active = true;
      setPeek(null);
      setDragId(it.id);
      dragRef.current = { id: it.id, gx: sx - slot.left, gy: sy - slot.top, px: sx, py: sy };
    };
    const buzz = () => {
      try {
        navigator.vibrate?.(15);
      } catch {
        /* no vibration */
      }
    };
    const onHold = () => {
      held = true;
      if (onPicture) {
        buzz();
        peekOpen = true;
        showPeek(it);
      } else if (touch) {
        lift(); // a finger held on the item (not on its picture) picks it up to move it
      }
    };
    function lift() {
      if (ended || active) return;
      peekOpen = false;
      setPeek(null);
      buzz();
      beginDrag();
    }
    function move(ev) {
      if (ended) return;
      if (!active) {
        if (peekOpen) return; // sliding with the preview up does nothing
        if (onPicture && !touch) return; // the picture is for the preview
        const far = Math.abs(ev.clientX - sx) > 8 || Math.abs(ev.clientY - sy) > 8;
        if (!far) return;
        window.clearTimeout(timer);
        if (touch && !held) {
          cleanup(); // the finger moved before the hold: it is a scroll, not a drag
          return;
        }
        beginDrag();
      }
      dragRef.current.px = ev.clientX;
      dragRef.current.py = ev.clientY;
      placeDragged();
      const y = ev.clientY;
      if (y < 90) window.scrollBy(0, -12);
      else if (y > window.innerHeight - 70) window.scrollBy(0, 12);
      const now = Date.now();
      if (now - lastSwap < 120) return; // let the last glide settle first
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('[data-mys-id]');
      const overId = el?.getAttribute('data-mys-id');
      if (!overId || overId === it.id) return;
      const r = el.getBoundingClientRect();
      const fx = (ev.clientX - r.left) / r.width;
      const fy = (ev.clientY - r.top) / r.height;
      if (fx < 0.18 || fx > 0.82 || fy < 0.18 || fy > 0.82) return; // only when well inside the other item
      const cur = itemsRef.current;
      const from = cur.findIndex((x) => x.id === it.id);
      const to = cur.findIndex((x) => x.id === overId);
      if (from < 0 || to < 0) return;
      const next = cur.slice();
      next.splice(to, 0, next.splice(from, 1)[0]);
      lastSwap = now;
      moved = true;
      flipFrom.current = new Map(listEls().map((n) => [n.getAttribute('data-mys-id'), n.getBoundingClientRect()]));
      itemsRef.current = next;
      setItems(next);
    }
    function cleanup() {
      window.clearTimeout(timer);
      window.clearTimeout(liftTimer);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('touchmove', stopScroll);
      window.removeEventListener('touchend', end);
      window.removeEventListener('touchcancel', end);
    }
    // the browser may cancel a held touch (for example when it thinks of a menu); the hold only ends when the finger lifts
    function onCancel() {
      if (touch && (held || active)) return;
      end();
    }
    function end() {
      if (ended) return;
      ended = true;
      cleanup();
      if (!peekOpen) setPeek(null);
      if (!held && !active) return;
      setDragId(null);
      // the tap that ends a hold or a drag must not open the item
      const eat = (ev) => {
        ev.stopPropagation();
        ev.preventDefault();
      };
      window.addEventListener('click', eat, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener('click', eat, true), 400);
      if (active) {
        // the item settles into its place
        const el = listRef.current?.querySelector(`[data-mys-id="${it.id}"]`);
        dragRef.current = null;
        if (el) {
          el.style.transition = GLIDE;
          el.style.transform = '';
          window.setTimeout(() => {
            el.style.transition = '';
          }, 460);
        }
      }
      if (moved) reorderItems(itemsRef.current.map((x) => x.id)).catch(() => flash('Could not save the new order.', true));
    }
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('touchmove', stopScroll, { passive: false });
    window.addEventListener('touchend', end);
    window.addEventListener('touchcancel', end);
    timer = window.setTimeout(onHold, onPicture ? 420 : 300);
  };

  /** the folders from the main page down to this one, itself included: [{ id, name }] */
  const pathTo = (folder) => {
    const path = [];
    for (let cur = folder; cur; cur = all.find((x) => x.id === cur.parent)) path.unshift({ id: cur.id, name: cur.name });
    return path;
  };
  const open = async (it) => {
    if (it.type === 'folder') {
      // one history entry per folder, so the phone's Back button goes up one folder at a time
      const path = pathTo(it);
      const known = path.length === trail.length + 1 ? trail.length : 0; // found by the search: it may be in another folder
      for (let d = known + 1; d <= path.length; d += 1) window.history.pushState({ ...window.history.state, mysDepth: d }, '');
      setTrail(path);
      setFileQ('');
      return;
    }
    try {
      const blob = await getBlob(it.id);
      if (!blob) {
        flash('This file could not be found on the device.', true);
        return;
      }
      if (isPdf(it) || isPpt(it) || isImage(it)) setViewing({ blob: blob.type && !isPpt(it) ? blob : new Blob([blob], { type: mimeOf(it) }), item: it });
      else flash('This file type cannot be opened here.', true);
    } catch (e) {
      flash(e.message || 'Could not open the file.', true);
    }
  };

  // Download: a copy goes to the Downloads folder (the app saves it through its bridge, a browser downloads it)
  const downloadFile = async (it) => {
    try {
      const blob = it.id ? await getBlob(it.id) : viewing?.blob;
      if (!blob) {
        flash('This file could not be found on the device.', true);
        return;
      }
      // an older app can only save PDFs (it would name a photo "photo.png.pdf"); the newer app saves any of them
      const oldApp = window.AndroidPdfSaver && typeof window.AndroidPdfSaver.shareBegin !== 'function';
      if (oldApp && !isPdf(it)) {
        flash('Please update the app to download photos.', true);
        return;
      }
      if (window.AndroidPdfSaver && isPpt(it) && typeof window.AndroidPdfSaver.openedFileChunk !== 'function') {
        flash('Please update the app to download PPT files. Share works.', true);
        return;
      }
      await saveFile(await blob.arrayBuffer(), outName(it), mimeOf(it));
      flash('Downloading…');
    } catch (e) {
      flash(e.message || 'Could not download the file.', true);
    }
  };
  const downloadNote = async (n) => {
    flash('Making the PDF…');
    try {
      const blob = await noteAsPdf(n);
      await saveFile(await blob.arrayBuffer(), `${pdfName(n.name)}.pdf`, 'application/pdf');
      flash('Downloading…');
    } catch (e) {
      flash(e.message || 'Could not download the note.', true);
    }
  };

  // Share: the phone's own share sheet (WhatsApp, Drive, ...). If it cannot share files, the file is saved to Downloads instead.
  const shareFile = async (it) => {
    try {
      const blob = it.id ? await getBlob(it.id) : viewing?.blob;
      if (!blob) {
        flash('This file could not be found on the device.', true);
        return;
      }
      const msgText = await shareOrSave(blob, outName(it), mimeOf(it));
      if (msgText) flash(msgText);
    } catch (e) {
      flash(e.message || 'Could not share the file.', true);
    }
  };

  const noteAsPdf = (n) =>
    makeNotePdf({ name: n.name, pages: notePagesOf(n).map(sanitizeNoteHtml), written: fmtStamp(n.created || n.updated) });
  const shareNotePdf = async (n) => {
    flash('Making the PDF…');
    try {
      const msgText = await shareOrSave(await noteAsPdf(n), `${pdfName(n.name)}.pdf`, 'application/pdf');
      if (msgText) flash(msgText);
      else setMsg(null);
    } catch (e) {
      flash(e.message || 'Could not make the PDF.', true);
    }
  };

  // index 0 = My Store (main). Goes through the browser history when the folders were opened that way.
  const goUp = (index) => {
    const steps = trail.length - index;
    if (steps > 0 && window.history.state?.mysDepth === trail.length) window.history.go(-steps);
    else setTrail((t) => t.slice(0, index));
  };
  useEffect(() => {
    const onPop = () => {
      const d = window.history.state?.mysDepth || 0;
      setTrail((t) => (d < t.length ? t.slice(0, d) : t));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const openInTool = async (it, tool) => {
    try {
      const blob = await getBlob(it.id);
      if (!blob) {
        flash('This file could not be found on the device.', true);
        return;
      }
      sendTo(tool, [{ blob: blob.type ? blob : new Blob([blob], { type: isPdf(it) ? 'application/pdf' : 'image/jpeg' }), name: it.name }]);
      navigate(`/tools/${tool}`);
    } catch (e) {
      flash(e.message || 'Could not open the file.', true);
    }
  };

  const startNote = async () => {
    try {
      const n = await createNote();
      setOpenNote(n);
    } catch (e) {
      flash(e.message || 'Could not create the note.', true);
    }
  };

  const shownNotes = useMemo(() => {
    const w = noteQ.trim().toLowerCase();
    return w ? notes.filter((n) => `${n.name} ${n.text || ''}`.toLowerCase().includes(w)) : notes;
  }, [notes, noteQ]);

  // the search looks through every folder; the kinds only narrow the folder that is open
  const words = fileQ.trim().toLowerCase();
  const narrowed = !!words || kind !== 'all';
  const shown = useMemo(() => {
    if (words) return all.filter((x) => x.type !== 'note' && x.name.toLowerCase().includes(words)).sort((a, b) => b.updated - a.updated);
    return kind === 'all' ? items : items.filter((x) => kindOf(x) === kind);
  }, [all, items, words, kind]);
  const kinds = KINDS.map(([id, label]) => [id, label, id === 'all' ? items.length : items.filter((x) => kindOf(x) === id).length]).filter((k) => k[2]);
  const files = all.filter((x) => x.type === 'file');
  const used = files.reduce((sum, x) => sum + (Number(x.size) || 0), 0);
  const aboutItem = (it) => {
    if (it.type === 'folder') {
      const n = all.filter((x) => x.parent === it.id && x.type !== 'note').length;
      return n ? plural(n, 'item') : 'Empty';
    }
    return `${fmtSize(it.size)} · ${rel(it.updated)}`;
  };
  const placeOf = (it) => (it.parent === ROOT_ID ? 'My Store' : all.find((x) => x.id === it.parent)?.name || 'My Store');
  const pickFiles = () => fileInput.current?.click();

  const crumbs = useMemo(() => [{ name: 'My Store' }, ...trail], [trail]);

  const viewer = viewing && (
    <PdfViewer
      file={viewing.blob}
      name={viewing.item.name}
      placeId={viewing.item.id}
      onClose={closeViewer}
      onShare={() => shareFile(viewing.item)}
      onDownload={() => downloadFile(viewing.item)}
      onKeep={viewing.item.id || !supported ? undefined : keepOpened}
    />
  );

  if (openNote) {
    return (
      <>
      {viewer}
      <NoteEditor
        note={openNote}
        onClose={() => {
          setOpenNote(null);
          reload();
        }}
        onDelete={async () => {
          await deleteItem(openNote.id);
          setOpenNote(null);
          flash('Note deleted.');
          reload();
        }}
      />
      </>
    );
  }

  return (
    <div className="tl-page tl-home mys-page">
      {locked && (
        <div className="mys-lock" role="dialog" aria-label="My Store is locked">
          <div className="mys-lock-card">
            <span className="mys-lock-ico" aria-hidden="true" />
            <h2>My Store is locked</h2>
            <p>Unlock with your phone screen lock.</p>
            <button type="button" className="tl-btn" onClick={unlock} disabled={asking}>
              Unlock
            </button>
            <button type="button" className="mys-lock-back" onClick={() => goBackOrHome(navigate)}>
              Go back
            </button>
          </div>
        </div>
      )}
      <header className="tl-top tl-dock">
        <button type="button" className="tl-back" aria-label="Back" onClick={() => (trail.length && tab === 'files' ? goUp(trail.length - 1) : goBackOrHome(navigate))}>
          <ion-icon name="arrow-back-outline"></ion-icon>
        </button>
        <div>
          <h1>My Store</h1>
          <p>{files.length ? `${plural(files.length, 'file')}, ${fmtSize(used)} saved` : 'Your own files'}</p>
        </div>
        {canLock && (
          <button type="button" className={`mys-lockbtn ${lockOn ? 'on' : ''}`} aria-label={lockOn ? 'Turn off screen lock' : 'Turn on screen lock'} aria-pressed={lockOn} onClick={toggleLock}>
            <span className="mys-lock-ico" aria-hidden="true" />
          </button>
        )}
        <img className="tl-logo" src="/small-logo.png?v=2" alt="" />
      </header>

      <main className="tl-wrap mys-wrap" {...dropProps}>
        {dropping && (
          <div className="mys-drop" aria-hidden="true">
            <ion-icon name="cloud-upload-outline"></ion-icon>
            <b>Drop your PDF, PPT or photo here</b>
            <span>It will be added to this folder</span>
          </div>
        )}
        {!email && (
          <div className="mys-login">
            <span>Log in to keep these files under your account.</span>
            <button type="button" onClick={() => navigate('/login')}>Log in</button>
          </div>
        )}
        {!supported && <p className="mys-note is-bad">This browser does not allow saving files here. My Store cannot be used.</p>}

        <div className="mys-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'files'} className={tab === 'files' ? 'on' : ''} onClick={() => setTab('files')}>
            <ion-icon name="folder-outline"></ion-icon> Files
            {files.length > 0 && <em>{files.length}</em>}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'notes'} className={tab === 'notes' ? 'on' : ''} onClick={() => setTab('notes')}>
            <ion-icon name="create-outline"></ion-icon> Notepad
            {notes.length > 0 && <em>{notes.length}</em>}
          </button>
        </div>

        {tab === 'files' && (
          <>
            <div className="mys-find">
              <div className="mys-search">
                <ion-icon name="search-outline"></ion-icon>
                <input className="mys-input" type="search" placeholder="Search all files" aria-label="Search all files" value={fileQ} onChange={(e) => setFileQ(e.target.value)} />
              </div>
              <button type="button" className="mys-square" disabled={!supported} aria-label="New folder" title="New folder" onClick={() => setSheet({ kind: 'folder' })}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11V9a2 2 0 0 0-2-2h-6l-2-2.500H5a2 2 0 0 0-2 2V17a2 2 0 0 0 2 2h7M18 14v7M14.500 17.500h7" /></svg>
              </button>
              <button type="button" className="mys-square" aria-label={view === 'grid' ? 'Show as a list' : 'Show as cards'} title={view === 'grid' ? 'List view' : 'Card view'} onClick={() => setView(view === 'grid' ? 'list' : 'grid')}>
                <span className={view === 'grid' ? 'mys-vi-list' : 'mys-vi-grid'} aria-hidden="true" />
              </button>
              <input ref={fileInput} type="file" accept={`application/pdf,image/*,${PPTX_MIME},.pptx`} multiple hidden onChange={onPick} />
            </div>

            {trail.length > 0 && !words && (
              <nav className="mys-crumbs" aria-label="Folders">
                {crumbs.map((c, i) => (
                  <React.Fragment key={`${c.id || 'root'}-${i}`}>
                    {i > 0 && <ion-icon name="chevron-forward-outline"></ion-icon>}
                    <button type="button" className={i === crumbs.length - 1 ? 'is-here' : ''} onClick={() => goUp(i)} disabled={i === crumbs.length - 1}>
                      {c.name}
                    </button>
                  </React.Fragment>
                ))}
              </nav>
            )}

            {!words && kinds.length > 2 && (
              <div className="mys-kinds">
                {kinds.map(([id, label, n]) => (
                  <button key={id} type="button" className={`tl-chipbtn ${kind === id ? 'is-on' : ''}`} aria-pressed={kind === id} onClick={() => setKind(id)}>
                    {label} <b>{n}</b>
                  </button>
                ))}
              </div>
            )}

            {loading ? (
              <p className="mys-empty">Opening…</p>
            ) : words && !shown.length ? (
              <p className="mys-empty">No file or folder matches “{fileQ.trim()}”.</p>
            ) : !shown.length && !narrowed ? (
              <button type="button" className="mys-first" disabled={!supported} onClick={pickFiles}>
                <span><ion-icon name="cloud-upload-outline"></ion-icon></span>
                <b>{trail.length ? 'This folder is empty' : 'Add your first file'}</b>
                <small>Tap to choose PDFs, PPTs or photos. They stay on this device and open without internet.</small>
              </button>
            ) : (
              <ul ref={listRef} className={`mys-list ${view === 'grid' ? 'is-grid' : ''}`}>
                {shown.map((it, idx) => (
                  <li key={it.id} data-mys-id={it.id} onPointerDown={narrowed ? undefined : (e) => startPress(e, it)} onContextMenu={(e) => e.preventDefault()} className={`${view === 'grid' ? 'mys-tile' : 'mys-row'} ${dragId === it.id ? 'is-dragging' : ''}`} style={{ '--i': Math.min(idx, 10) }}>
                    <button type="button" className="mys-main" onClick={() => open(it)}>
                      <Picture it={it} />
                      <span className="mys-text">
                        <b>{it.name}</b>
                        <small>{words ? `In ${placeOf(it)} · ` : ''}{aboutItem(it)}</small>
                      </span>
                    </button>
                    <button type="button" className="mys-dots" aria-label={`Options for ${it.name}`} onClick={() => setSheet({ kind: 'menu', item: it })}>
                      <span className="mys-dots-ico" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {items.length > 1 && !narrowed && <p className="mys-foot">Hold a picture to look at it. Hold and slide an item to change its place.</p>}
          </>
        )}

        {tab === 'notes' && (
          <>
            {notes.length > 1 && (
              <div className="mys-find">
                <div className="mys-search">
                  <ion-icon name="search-outline"></ion-icon>
                  <input className="mys-input" type="search" placeholder="Search your notes" aria-label="Search your notes" value={noteQ} onChange={(e) => setNoteQ(e.target.value)} />
                </div>
              </div>
            )}
            {notes.length > 0 && shownNotes.length === 0 ? (
              <p className="mys-empty">No note matches “{noteQ}”.</p>
            ) : notes.length === 0 ? (
              <button type="button" className="mys-first" disabled={!supported} onClick={startNote}>
                <span><ion-icon name="create-outline"></ion-icon></span>
                <b>Write your first note</b>
                <small>It is saved on this device as you type.</small>
              </button>
            ) : (
              <div className="mys-notes">
                {shownNotes.map((n, idx) => (
                  <article key={n.id} className={`mys-notecard t${tintOf(n.id)}`} style={{ '--i': Math.min(idx, 10) }}>
                    <button type="button" className="mys-notebody" onClick={() => setOpenNote(n)}>
                      <span className="mys-notechip" aria-hidden="true">
                        <ion-icon name="create-outline"></ion-icon>
                      </span>
                      <b>{n.name}</b>
                      <p>{(n.text || '').trim() || 'Empty note'}</p>
                    </button>
                    <footer>
                      <span>
                        {fmtStamp(n.created || n.updated)}
                        {wordCount(n.text) > 0 ? ` · ${wordCount(n.text)} ${wordCount(n.text) === 1 ? 'word' : 'words'}` : ''}
                      </span>
                      <button type="button" className="mys-dots" aria-label={`Options for ${n.name}`} onClick={() => setSheet({ kind: 'noteMenu', item: n })}>
                        <span className="mys-dots-ico" aria-hidden="true" />
                      </button>
                    </footer>
                  </article>
                ))}
              </div>
            )}
          </>
        )}
      </main>

      {supported && !loading && !locked && (tab === 'files' ? items.length > 0 : notes.length > 0) && (
        <button type="button" className="mys-add" onClick={tab === 'files' ? pickFiles : startNote}>
          <ion-icon name="add-outline"></ion-icon>
          {tab === 'files' ? 'Add PDF, PPT or photo' : 'New note'}
        </button>
      )}

      {msg && (
        <div className={`mys-toast ${msg.error ? 'is-bad' : ''}`} role="status">
          {msg.text}
        </div>
      )}

      {sheet?.kind === 'folder' && (
        <NameSheet
          title="New folder"
          button="Create folder"
          initial=""
          onClose={() => setSheet(null)}
          onSave={(name) => {
            setSheet(null);
            run(() => createFolder(here, name), 'Folder created.');
          }}
        />
      )}
      {sheet?.kind === 'rename' && (
        <NameSheet
          title="Rename"
          button="Save name"
          initial={sheet.item.name}
          onClose={() => setSheet(null)}
          onSave={(name) => {
            const id = sheet.item.id;
            setSheet(null);
            run(() => renameItem(id, name), 'Renamed.');
          }}
        />
      )}
      {sheet?.kind === 'noteMenu' && (
        <Sheet title={sheet.item.name} onClose={() => setSheet(null)}>
          <div className="mys-menu">
            <button type="button" onClick={() => { const n = sheet.item; setSheet(null); setOpenNote(n); }}>
              <ion-icon name="open-outline"></ion-icon> Open
            </button>
            <button type="button" onClick={() => { const n = sheet.item; setSheet(null); shareNotePdf(n); }}>
              <ion-icon name="paper-plane-outline"></ion-icon> Share as PDF
            </button>
            <button
              type="button"
              onClick={async () => {
                const n = sheet.item;
                setSheet(null);
                const m = await shareText(n.name, noteBody(n));
                if (m) flash(m, m.startsWith('Could not'));
              }}
            >
              <ion-icon name="document-text-outline"></ion-icon> Share as text
            </button>
            <button type="button" onClick={() => { const n = sheet.item; setSheet(null); downloadNote(n); }}>
              <ion-icon name="download-outline"></ion-icon> Download PDF
            </button>
            <button type="button" className="is-bad" onClick={() => setSheet({ kind: 'delete', item: sheet.item })}>
              <ion-icon name="trash-outline"></ion-icon> Delete
            </button>
          </div>
        </Sheet>
      )}
      {sheet?.kind === 'menu' && (
        <Sheet title={sheet.item.name} sub={aboutItem(sheet.item)} item={sheet.item} onClose={() => setSheet(null)}>
          {sheet.item.type === 'file' && (
            <>
              <div className="mys-quick">
                <button type="button" onClick={() => { const it = sheet.item; setSheet(null); open(it); }}>
                  <ion-icon name="open-outline"></ion-icon> Open
                </button>
                <button type="button" onClick={() => { const it = sheet.item; setSheet(null); shareFile(it); }}>
                  <ion-icon name="paper-plane-outline"></ion-icon> Share
                </button>
                <button type="button" onClick={() => { const it = sheet.item; setSheet(null); downloadFile(it); }}>
                  <ion-icon name="download-outline"></ion-icon> Download
                </button>
              </div>
              {!isPpt(sheet.item) && <div className="tl-next mys-tools">
                <span>Use it in a free tool</span>
                {(isPdf(sheet.item) ? PDF_TOOLS : IMG_TOOLS).map(([id, label]) => (
                  <button key={id} type="button" className="tl-chipbtn" onClick={() => { const it = sheet.item; setSheet(null); openInTool(it, id); }}>
                    {label}
                  </button>
                ))}
              </div>}
            </>
          )}
          <div className="mys-menu">
            {sheet.item.type === 'folder' && (
              <button type="button" onClick={() => { const it = sheet.item; setSheet(null); open(it); }}>
                <ion-icon name="open-outline"></ion-icon> Open
              </button>
            )}
            <button type="button" onClick={() => setSheet({ kind: 'rename', item: sheet.item })}>
              <ion-icon name="create-outline"></ion-icon> Rename
            </button>
            <button type="button" onClick={() => setSheet({ kind: 'move', item: sheet.item })}>
              <ion-icon name="arrow-forward-outline"></ion-icon> Move to a folder
            </button>
            <button type="button" className="is-bad" onClick={() => setSheet({ kind: 'delete', item: sheet.item })}>
              <ion-icon name="trash-outline"></ion-icon> Delete
            </button>
          </div>
        </Sheet>
      )}
      {sheet?.kind === 'move' && <MoveSheet item={sheet.item} onClose={() => setSheet(null)} onPick={(to) => { const id = sheet.item.id; setSheet(null); run(() => moveItem(id, to), 'Moved.'); }} />}
      {sheet?.kind === 'delete' && (
        <Sheet title="Delete this?" onClose={() => setSheet(null)}>
          <p className="mys-sure">
            <b>{sheet.item.name}</b>
            {sheet.item.type === 'folder' ? ' and everything inside it' : ''} will be removed from this device for good.
          </p>
          <div className="mys-form">
            <button type="button" className="tl-btn is-ghost" onClick={() => setSheet(null)}>
              Keep it
            </button>
            <button
              type="button"
              className="tl-btn mys-danger"
              onClick={() => {
                const id = sheet.item.id;
                setSheet(null);
                run(() => deleteItem(id), 'Deleted.');
              }}
            >
              Delete
            </button>
          </div>
        </Sheet>
      )}

      {viewer}
      {peek && (
        <div
          className="mys-peek"
          role="presentation"
          onClick={() => {
            if (Date.now() - peek.at > 450) setPeek(null);
          }}
        >
          <div className="mys-peek-card" onClick={(e) => e.stopPropagation()}>
            {peek.src ? <img src={peek.src} alt="" /> : <p>Opening…</p>}
            <b>{peek.name}</b>
          </div>
          <span className="mys-peek-hint">Tap outside to close</span>
        </div>
      )}
    </div>
  );
}

function MoveSheet({ item, onClose, onPick }) {
  const [list, setList] = useState(null);
  useEffect(() => {
    folderChoices(item.type === 'folder' ? item.id : null).then(setList).catch(() => setList([]));
  }, [item]);
  return (
    <Sheet title="Move to" onClose={onClose}>
      {!list ? (
        <p className="mys-empty">Loading…</p>
      ) : (
        <div className="mys-menu">
          {list.map((f) => (
            <button key={f.id} type="button" disabled={f.id === item.parent} onClick={() => onPick(f.id)}>
              <ion-icon name={f.id === ROOT_ID ? 'home-outline' : 'folder-outline'}></ion-icon> {f.path}
              {f.id === item.parent && <em>here</em>}
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
}

/** the notepad: a title and the text, saved as you type */
const notePagesOf = (n) => (Array.isArray(n.pages) && n.pages.length ? n.pages : [n.html || htmlFromText(n.text)]);

function NoteEditor({ note, onClose, onDelete }) {
  const [title, setTitle] = useState(note.name === 'Untitled' && !note.text ? '' : note.name);
  const uid = useRef(0);
  const [pages, setPages] = useState(() => notePagesOf(note).map((h) => ({ id: (uid.current += 1), html: sanitizeNoteHtml(h) })));
  const vals = useRef({}); // page id -> { html, text } as typed
  const [tick, setTick] = useState(0);
  const [state, setState] = useState('saved'); // saved | saving | error (only an error is shown)
  const first = useRef(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [dropPage, setDropPage] = useState(null);
  const [shareSheet, setShareSheet] = useState(false);
  const [shared, setShared] = useState('');
  const [fmt, setFmt] = useState({});
  const [topPx, setTopPx] = useState(56);
  const pageRef = useRef(null);
  const focusNext = useRef(0);

  const collect = () => {
    const list = pages.map((p) => vals.current[p.id] || { html: p.html, text: '' });
    return {
      htmls: list.map((v) => v.html),
      text: list
        .map((v) => v.text)
        .filter(Boolean)
        .join('\n\n'),
    };
  };
  const latest = useRef(null);
  latest.current = { title, collect };

  // the style bar sticks right under the page header
  useEffect(() => {
    const head = pageRef.current?.querySelector('.tl-top');
    if (!head) return undefined;
    const set = () => setTopPx(Math.round(head.getBoundingClientRect().height));
    set();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(set) : null;
    ro?.observe(head);
    window.addEventListener('resize', set);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', set);
    };
  }, []);

  const fill = (p) => (el) => {
    if (!el || el.dataset.filled) return;
    el.dataset.filled = '1';
    el.innerHTML = p.html;
    if (!vals.current[p.id]) vals.current[p.id] = { html: p.html, text: el.innerText.trim() };
    if (focusNext.current === p.id) {
      focusNext.current = 0;
      el.focus();
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  };
  const onInput = (p) => (e) => {
    const el = e.currentTarget;
    vals.current[p.id] = { html: sanitizeNoteHtml(el.innerHTML), text: el.innerText.replace(/\u00a0/g, ' ').replace(/\n{3,}/g, '\n\n').trim() };
    setTick((t) => t + 1);
  };

  const refreshFmt = () => {
    try {
      setFmt({
        b: document.queryCommandState('bold'),
        i: document.queryCommandState('italic'),
        u: document.queryCommandState('underline'),
        h: String(document.queryCommandValue('formatBlock')).toLowerCase() === 'h2',
        ul: document.queryCommandState('insertUnorderedList'),
        ol: document.queryCommandState('insertOrderedList'),
      });
    } catch {
      /* the buttons just stay as they are */
    }
  };
  useEffect(() => {
    const onSel = () => {
      const n = document.getSelection()?.anchorNode;
      if (n && pageRef.current?.querySelector('.mys-sheets')?.contains(n)) refreshFmt();
    };
    document.addEventListener('selectionchange', onSel);
    return () => document.removeEventListener('selectionchange', onSel);
  }, []);

  // a style button works on the page the cursor is in
  const run = (cmd, value) => {
    const sel = document.getSelection();
    const inSheet = sel?.anchorNode && pageRef.current?.querySelector('.mys-sheets')?.contains(sel.anchorNode);
    if (!inSheet) pageRef.current?.querySelector('.mys-editor')?.focus();
    document.execCommand(cmd, false, value);
    const host = document.getSelection()?.anchorNode;
    const ed = (host?.nodeType === 1 ? host : host?.parentElement)?.closest?.('.mys-editor');
    ed?.dispatchEvent(new Event('input', { bubbles: true }));
    refreshFmt();
  };
  const heading = () => run('formatBlock', fmt.h ? 'div' : 'h2');
  const keepFocus = (e) => e.preventDefault(); // a style button must not take the cursor away from the text

  const onPaste = (e) => {
    e.preventDefault();
    const t = (e.clipboardData || window.clipboardData)?.getData('text/plain') || '';
    document.execCommand('insertText', false, t);
  };

  const addPage = () => {
    uid.current += 1;
    focusNext.current = uid.current;
    setPages((list) => [...list, { id: uid.current, html: '' }]);
    setTick((t) => t + 1);
  };
  const removePage = (id) => {
    setPages((list) => (list.length > 1 ? list.filter((p) => p.id !== id) : list));
    delete vals.current[id];
    setDropPage(null);
    setTick((t) => t + 1);
  };
  const askRemove = (p) => {
    const v = vals.current[p.id];
    if (v && v.text) setDropPage(p.id);
    else removePage(p.id);
  };

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return undefined;
    }
    setState('saving');
    const t = setTimeout(() => {
      const { htmls, text } = collect();
      saveNote(note.id, title, text, htmls)
        .then(() => setState('saved'))
        .catch(() => setState('error'));
    }, 500);
    return () => clearTimeout(t);
  }, [title, tick, pages.length, note.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // leaving: write the last change at once
  const leave = async () => {
    try {
      const { htmls, text } = latest.current.collect();
      await saveNote(note.id, latest.current.title, text, htmls);
    } catch {
      /* the message below already told the student */
    }
    onClose();
  };

  const asNote = () => {
    const { htmls, text } = collect();
    return { name: title.trim() || 'Untitled', pages: htmls, html: htmls[0], text, created: note.created, updated: note.updated };
  };
  const flashHere = (m) => {
    setShared(m);
    window.setTimeout(() => setShared(''), 3500);
  };
  const sharePdf = async () => {
    setShareSheet(false);
    flashHere('Making the PDF…');
    try {
      const n = asNote();
      const blob = await makeNotePdf({ name: n.name, pages: n.pages.map(sanitizeNoteHtml), written: fmtStamp(n.created || n.updated) });
      const m = await shareOrSave(blob, `${pdfName(n.name)}.pdf`, 'application/pdf');
      flashHere(m);
    } catch (e) {
      flashHere(e.message || 'Could not make the PDF.');
    }
  };
  const shareAsText = async () => {
    setShareSheet(false);
    const m = await shareText(title.trim(), noteBody({ name: title.trim(), text: collect().text }));
    if (m) flashHere(m);
  };

  const btn = (label, on, cls, onClick, child) => (
    <button type="button" className={`${cls} ${on ? 'on' : ''}`} aria-label={label} aria-pressed={!!on} onPointerDown={keepFocus} onMouseDown={keepFocus} onClick={onClick}>
      {child}
    </button>
  );

  return (
    <div className="tl-page tl-home mys-page" ref={pageRef} style={{ '--mys-top': `${topPx}px` }}>
      <header className="tl-top tl-dock mys-dock">
        <button type="button" className="tl-back" aria-label="Back to My Store" onClick={leave}>
          <ion-icon name="arrow-back-outline"></ion-icon>
        </button>
        <div>
          <h1>Notepad</h1>
          {(shared || state === 'error') && <p>{shared || 'Could not save. The device may be out of space.'}</p>}
        </div>
        <button type="button" className="mys-dots" aria-label="Share this note" onClick={() => setShareSheet(true)}>
          <ion-icon name="paper-plane-outline"></ion-icon>
        </button>
        <button type="button" className="mys-dots" aria-label="Delete this note" onClick={() => setConfirmDelete(true)}>
          <ion-icon name="trash-outline"></ion-icon>
        </button>
      </header>
      <div className="mys-fmt" role="toolbar" aria-label="Text style">
        {btn('Heading', fmt.h, '', heading, 'H')}
        {btn('Bold', fmt.b, 'is-b', () => run('bold'), 'B')}
        {btn('Italic', fmt.i, 'is-i', () => run('italic'), 'I')}
        {btn('Underline', fmt.u, 'is-u', () => run('underline'), 'U')}
        <span className="mys-fmt-sep" aria-hidden="true" />
        {btn('Bullet list', fmt.ul, '', () => run('insertUnorderedList'), <span className="mys-fmt-ul" aria-hidden="true" />)}
        {btn('Numbered list', fmt.ol, '', () => run('insertOrderedList'), '1.')}
        <span className="mys-fmt-sep" aria-hidden="true" />
        <button type="button" className="is-add" aria-label="Add a page" onPointerDown={keepFocus} onMouseDown={keepFocus} onClick={addPage}>
          <ion-icon name="add-outline"></ion-icon>
        </button>
      </div>
      <main className="tl-wrap mys-wrap mys-note-wrap">
        <input className="mys-note-title" placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
        <p className="mys-note-date">Written {fmtStamp(note.created || note.updated)}</p>
        <div className="mys-sheets">
          {pages.map((p, i) => (
            <section className="mys-leaf" key={p.id}>
              {pages.length > 1 && (
                <header className="mys-leaf-top">
                  <span>
                    Page {i + 1} of {pages.length}
                  </span>
                  <button type="button" aria-label={`Remove page ${i + 1}`} onClick={() => askRemove(p)}>
                    <ion-icon name="close-outline"></ion-icon>
                  </button>
                </header>
              )}
              <div
                ref={fill(p)}
                className="mys-editor"
                contentEditable
                suppressContentEditableWarning
                role="textbox"
                aria-multiline="true"
                aria-label={`Note page ${i + 1}`}
                data-placeholder="Write here…"
                spellCheck
                onInput={onInput(p)}
                onPaste={onPaste}
                onKeyUp={refreshFmt}
              />
            </section>
          ))}
        </div>
      </main>
      {shareSheet && (
        <Sheet title="Share this note" onClose={() => setShareSheet(false)}>
          <div className="mys-menu">
            <button type="button" onClick={sharePdf}>
              <ion-icon name="paper-plane-outline"></ion-icon> Share as PDF
            </button>
            <button type="button" onClick={shareAsText}>
              <ion-icon name="document-text-outline"></ion-icon> Share as text
            </button>
          </div>
        </Sheet>
      )}
      {dropPage && (
        <Sheet title="Remove this page?" onClose={() => setDropPage(null)}>
          <p className="mys-sure">What is written on this page will be removed.</p>
          <div className="mys-form">
            <button type="button" className="tl-btn is-ghost" onClick={() => setDropPage(null)}>
              Keep it
            </button>
            <button type="button" className="tl-btn mys-danger" onClick={() => removePage(dropPage)}>
              Remove
            </button>
          </div>
        </Sheet>
      )}
      {confirmDelete && (
        <Sheet title="Delete this note?" onClose={() => setConfirmDelete(false)}>
          <p className="mys-sure">It will be removed from this device for good.</p>
          <div className="mys-form">
            <button type="button" className="tl-btn is-ghost" onClick={() => setConfirmDelete(false)}>
              Keep it
            </button>
            <button type="button" className="tl-btn mys-danger" onClick={onDelete}>
              Delete
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
