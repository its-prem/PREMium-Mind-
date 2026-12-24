import React, { useEffect, useRef, useState } from 'react';
import { loadPdfJs, PDF_FONTS } from '../lib/pdfViewer';
import { loadPdfLib, formatBytes, downloadBlob } from '../lib/cdn';
import { DownloadIcon, AddMore, FilePick, FileCard, Steps, baseName, openPdf, readBytes, safeName } from './shared';
import PdfViewer from './PdfViewer';
import PageStrip from './PageStrip';
import WatermarkStage from './WatermarkStage';
import { MoreActions } from './ResultActions';
import { useIncoming } from './handoff';
import { withSuffix } from './naming';
import { keepFile, loadKeptFile, dropKeptFile, loadKept, saveKept, dropKept } from '../lib/keep';

const COLORS = ['#dc2626', '#09090b', '#2563eb', '#16a34a', '#7c3aed', '#71717a'];
const LATIN = /^[\x20-\x7E\xA0-\xFF]*$/; // the built-in PDF fonts only know these letters

// Fonts the PDF can use without downloading anything: css family + the pdf-lib names (normal, bold, italic, bold italic)
const FONTS = {
  sans: { label: 'Sans (Helvetica)', css: 'Helvetica, Arial, sans-serif', pdf: ['Helvetica', 'HelveticaBold', 'HelveticaOblique', 'HelveticaBoldOblique'] },
  serif: { label: 'Serif (Times)', css: '"Times New Roman", Times, serif', pdf: ['TimesRoman', 'TimesRomanBold', 'TimesRomanItalic', 'TimesRomanBoldItalic'] },
  mono: { label: 'Typewriter (Courier)', css: '"Courier New", Courier, monospace', pdf: ['Courier', 'CourierBold', 'CourierOblique', 'CourierBoldOblique'] },
};
const fontKey = (family, bold, italic) => FONTS[family].pdf[(bold ? 1 : 0) + (italic ? 2 : 0)];

const SAVE_KEY = 'watermark';
const DEFAULTS = {
  mode: 'text', text: 'CONFIDENTIAL', size: 56, color: '#dc2626', family: 'sans', bold: true, italic: false,
  logoSize: 35, opacity: 25, angle: 45, layout: 'center', posX: 50, posY: 50, suffix: '-watermarked', fileCount: 0,
};

// where the watermark can be put with one tap: [name, left-right %, top-bottom %]
const PLACES = [
  ['Top left', 3, 3], ['Top', 50, 3], ['Top right', 97, 3],
  ['Left', 3, 50], ['Centre', 50, 50], ['Right', 97, 50],
  ['Bottom left', 3, 97], ['Bottom', 50, 97], ['Bottom right', 97, 97],
];
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
/** Any angle as 0 to 359; close to a straight or diagonal one it clicks into it */
const tidyAngle = (a) => {
  const n = ((a % 360) + 360) % 360;
  const near = Math.round(n / 45) * 45;
  return Math.round(Math.abs(n - near) < 4 ? near : n) % 360;
};
const PREVIEW = 1000; // width of the preview page in pixels: stays sharp when zoomed in

const EDGE = 24; // gap from the page edge for the corner layout, in PDF points
let uid = 1;

const hexToRgb = (hex) => [
  parseInt(hex.slice(1, 3), 16) / 255,
  parseInt(hex.slice(3, 5), 16) / 255,
  parseInt(hex.slice(5, 7), 16) / 255,
];

/**
 * Centres of the watermarks for a page of w x h, for an item of itemW x itemH.
 * `up` = true when y grows upward (PDF coordinates), false for canvas coordinates.
 */
function placeSpots(layout, w, h, itemW, itemH, up, angleDeg = 0, pos = { x: 50, y: 50 }) {
  if (layout === 'custom') {
    // The sliders move the whole (rotated) item between the page edges: 0% = touching one edge, 100% = the other
    const rad = (angleDeg * Math.PI) / 180;
    const bw = Math.abs(itemW * Math.cos(rad)) + Math.abs(itemH * Math.sin(rad));
    const bh = Math.abs(itemW * Math.sin(rad)) + Math.abs(itemH * Math.cos(rad));
    const x = w > bw ? bw / 2 + (w - bw) * (pos.x / 100) : w / 2;
    const y = h > bh ? bh / 2 + (h - bh) * (pos.y / 100) : h / 2; // measured from the top
    return [[x, up ? h - y : y]];
  }
  if (layout === 'corner') {
    const x = w - itemW / 2 - EDGE;
    const y = EDGE + itemH / 2; // measured from the bottom edge
    return [[x, up ? y : h - y]];
  }
  if (layout === 'tiled') {
    // A line of text needs wide gaps between its rows; a photo is as good as square, so its own (turned) outline decides
    const rad = (angleDeg * Math.PI) / 180;
    const photo = itemH > itemW * 0.4;
    const bw = Math.abs(itemW * Math.cos(rad)) + Math.abs(itemH * Math.sin(rad));
    const bh = Math.abs(itemW * Math.sin(rad)) + Math.abs(itemH * Math.cos(rad));
    const stepX = Math.max(60, photo ? bw * 1.2 : itemW * 1.5);
    const stepY = Math.max(50, photo ? bh * 1.2 : itemH * 3.2);
    const spots = [];
    let row = 0;
    for (let y = stepY / 2; y < h + stepY && spots.length < 400; y += stepY, row += 1) {
      const shift = row % 2 ? stepX / 2 : 0;
      for (let x = -stepX / 2 + shift; x < w + stepX && spots.length < 400; x += stepX) {
        spots.push([x, up ? h - y : y]);
      }
    }
    return spots;
  }
  return [[w / 2, h / 2]];
}

const loadImg = (url) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('That image could not be read.'));
    img.src = url;
  });

const isPdf = (f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf';

/** PDF Watermark: stamp text OR a photo/logo on every page of one or many PDFs, with a live preview. */
export default function WatermarkTool() {
  const [saved] = useState(() => loadKept(SAVE_KEY, DEFAULTS));
  const [files, setFiles] = useState([]); // [{ id, file }]
  const [activeId, setActiveId] = useState(null); // the PDF shown in the preview
  const [names, setNames] = useState({}); // user-edited names by file id
  const [mode, setMode] = useState(saved.mode); // text | image
  const [text, setText] = useState(saved.text);
  const [size, setSize] = useState(saved.size);
  const [color, setColor] = useState(saved.color);
  const [family, setFamily] = useState(saved.family);
  const [bold, setBold] = useState(saved.bold);
  const [italic, setItalic] = useState(saved.italic);
  const [logo, setLogo] = useState(null); // { name, url, img }
  const [logoSize, setLogoSize] = useState(saved.logoSize); // % of the page width
  const [opacity, setOpacity] = useState(saved.opacity);
  const [angle, setAngle] = useState(saved.angle);
  const [layout, setLayout] = useState(saved.layout); // center | tiled | corner | custom
  const [posX, setPosX] = useState(saved.posX); // left-right, 0 to 100
  const [posY, setPosY] = useState(saved.posY); // top-bottom, 0 to 100
  const [suffix, setSuffix] = useState(saved.suffix);
  const [restored, setRestored] = useState(false);
  const [busy, setBusy] = useState('');
  const [results, setResults] = useState(null); // [{ id, blob, pages }]
  const [viewing, setViewing] = useState(null);
  const [msg, setMsg] = useState(null);
  const [page, setPage] = useState(null); // the page in the preview: { canvas, w, h } (w, h in PDF points)
  const [pageNo, setPageNo] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [viewErr, setViewErr] = useState('');
  const touched = useRef(false); // files were chosen before the saved ones came back
  const keptCount = useRef(saved.fileCount || 0);

  const active = files.find((f) => f.id === activeId) || files[0] || null;

  /* ---------- keep the uploaded PDFs on this device ---------- */
  const persist = (list) => {
    list.forEach((f, i) => keepFile(`watermark-pdf-${i}`, f.file));
    for (let i = list.length; i < keptCount.current; i += 1) dropKeptFile(`watermark-pdf-${i}`);
    keptCount.current = list.length;
  };

  const addFiles = (picked) => {
    const pdfs = picked.filter(isPdf);
    if (!pdfs.length) {
      setMsg({ err: true, text: 'Please choose PDF files.' });
      return;
    }
    touched.current = true;
    const added = pdfs.map((f) => ({ id: uid++, file: f }));
    const next = [...files, ...added];
    setFiles(next);
    if (!activeId) setActiveId(added[0].id);
    setResults(null);
    setRestored(false);
    setMsg(pdfs.length < picked.length ? { err: true, text: 'Only PDF files were added.' } : null);
    persist(next);
  };

  useIncoming('watermark', addFiles);

  const removeFile = (id) => {
    const next = files.filter((f) => f.id !== id);
    setFiles(next);
    if (activeId === id) setActiveId(next[0] ? next[0].id : null);
    setResults(null);
    persist(next);
  };

  const pickLogo = async (list) => {
    const f = list[0];
    if (!/^image\//.test(f.type)) {
      setMsg({ err: true, text: 'Please choose an image (PNG with a transparent background looks best).' });
      return;
    }
    try {
      const url = URL.createObjectURL(f);
      const img = await loadImg(url);
      if (logo) URL.revokeObjectURL(logo.url);
      setLogo({ name: f.name, url, img });
      setMsg(null);
      keepFile('watermark-logo', f);
    } catch (e) {
      setMsg({ err: true, text: e.message });
    }
  };

  useEffect(() => () => logo && URL.revokeObjectURL(logo.url), [logo]);

  // Bring back the last PDFs and logo after a refresh or when coming back later
  useEffect(() => {
    let dead = false;
    (async () => {
      const list = [];
      const count = saved.fileCount || 0;
      for (let i = 0; i < count; i += 1) {
        const f = await loadKeptFile(`watermark-pdf-${i}`);
        if (f) list.push({ id: uid++, file: f });
      }
      if (!count) {
        const old = await loadKeptFile('watermark-pdf'); // older single-file save
        if (old) list.push({ id: uid++, file: old });
      }
      const img = await loadKeptFile('watermark-logo');
      if (dead) return;
      if (list.length && !touched.current) {
        setFiles(list);
        setActiveId(list[0].id);
        keptCount.current = list.length;
        setRestored(true);
      }
      if (img) {
        try {
          const url = URL.createObjectURL(img);
          const el = await loadImg(url);
          if (!dead) setLogo({ name: img.name, url, img: el });
        } catch {
          /* ignore a broken saved image */
        }
      }
    })();
    return () => {
      dead = true;
    };
  }, []); // eslint-disable-line

  // Remember every setting as it changes
  useEffect(() => {
    saveKept(SAVE_KEY, { mode, text, size, color, family, bold, italic, logoSize, opacity, angle, layout, posX, posY, suffix, fileCount: files.length });
  }, [mode, text, size, color, family, bold, italic, logoSize, opacity, angle, layout, posX, posY, suffix, files.length]);

  const forget = () => {
    for (let i = 0; i < Math.max(keptCount.current, files.length); i += 1) dropKeptFile(`watermark-pdf-${i}`);
    dropKeptFile('watermark-pdf');
    dropKeptFile('watermark-logo');
    dropKept(SAVE_KEY);
    keptCount.current = 0;
    setFiles([]);
    setActiveId(null);
    setLogo(null);
    setResults(null);
    setRestored(false);
    setMsg({ ok: true, text: 'Saved files and settings removed from this device.' });
  };

  useEffect(() => setResults(null), [mode, text, size, color, family, bold, italic, logo, logoSize, opacity, angle, layout, posX, posY]);

  /* ---------- the page in the preview ---------- */
  useEffect(() => setPageNo(1), [active?.id]);
  useEffect(() => {
    if (!active) return undefined;
    let dead = false;
    let doc = null;
    setPage(null);
    setViewErr('');
    (async () => {
      try {
        const pdfjs = await loadPdfJs();
        doc = await pdfjs.getDocument({ ...PDF_FONTS, data: await readBytes(active.file) }).promise;
        if (dead) return;
        setPageCount(doc.numPages);
        const p = await doc.getPage(Math.min(pageNo, doc.numPages));
        const v1 = p.getViewport({ scale: 1 });
        const vw = p.getViewport({ scale: PREVIEW / v1.width });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(vw.width);
        canvas.height = Math.floor(vw.height);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await p.render({ canvasContext: ctx, viewport: vw }).promise;
        if (!dead) setPage({ canvas, w: v1.width, h: v1.height });
      } catch (e) {
        if (!dead) setViewErr(e.name === 'PasswordException' ? 'This PDF is locked with a password.' : 'This PDF cannot be shown.');
      } finally {
        doc?.destroy();
      }
    })();
    return () => {
      dead = true;
    };
  }, [active?.id, pageNo]); // eslint-disable-line

  /* ---------- the watermark on the preview ---------- */
  const textFont = (px) => `${italic ? 'italic ' : ''}${bold ? 'bold ' : ''}${px}px ${FONTS[family].css}`;
  /** Its size in preview pixels */
  const itemSize = (ctx, cw) => {
    if (mode === 'image') {
      if (!logo) return null;
      const iw = cw * (logoSize / 100);
      return [iw, iw * (logo.img.naturalHeight / logo.img.naturalWidth)];
    }
    const px = (size * cw) / page.w;
    ctx.font = textFont(px);
    return text.trim() ? [ctx.measureText(text).width, px] : null;
  };
  const paint = (ctx, cw, ch) => {
    const item = itemSize(ctx, cw);
    if (!item) return;
    const [iw, ih] = item;
    ctx.save();
    ctx.globalAlpha = opacity / 100;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    placeSpots(layout, cw, ch, iw, ih, false, angle, { x: posX, y: posY }).forEach(([x, y]) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((-angle * Math.PI) / 180);
      if (mode === 'image') ctx.drawImage(logo.img, -iw / 2, -ih / 2, iw, ih);
      else ctx.fillText(text, 0, 0);
      ctx.restore();
    });
    ctx.restore();
  };
  const mark = (() => {
    if (!page || layout === 'tiled') return null;
    const item = itemSize(page.canvas.getContext('2d'), page.canvas.width);
    if (!item) return null;
    const [x, y] = placeSpots(layout, page.canvas.width, page.canvas.height, item[0], item[1], false, angle, { x: posX, y: posY })[0];
    return { x, y, w: item[0], h: item[1], angle };
  })();

  // moved, resized or turned with the fingers
  const held = useRef(null);
  const onHold = () => {
    held.current = { size, logoSize, w: mark?.w || 0, h: mark?.h || 0 };
  };
  const onMark = ({ x, y, scale, turn }) => {
    const h = held.current;
    if (!h) return;
    const from = mode === 'image' ? h.logoSize : h.size;
    const to = mode === 'image' ? clamp(Math.round(from * scale), 5, 100) : clamp(Math.round(from * scale), 8, 200);
    const next = scale === 1 && turn === angle ? angle : tidyAngle(turn);
    const iw = (h.w * to) / from;
    const ih = (h.h * to) / from;
    const rad = (next * Math.PI) / 180;
    const bw = Math.abs(iw * Math.cos(rad)) + Math.abs(ih * Math.sin(rad));
    const bh = Math.abs(iw * Math.sin(rad)) + Math.abs(ih * Math.cos(rad));
    const W = page.canvas.width;
    const H = page.canvas.height;
    const share = (at, item, all) => (all > item ? clamp(((at - item / 2) / (all - item)) * 100, 0, 100) : 50);
    if (mode === 'image') setLogoSize(to);
    else setSize(to);
    setAngle(next);
    setPosX(share(x, bw, W));
    setPosY(share(y, bh, H));
    setLayout('custom');
  };

  /* ---------- names ---------- */
  const nameFor = (id) => names[id] ?? baseName(files.find((f) => f.id === id)?.file.name || 'file');
  const finalName = (id) => safeName(withSuffix(nameFor(id), suffix), 'pdf', 'watermarked');
  const shownSuffix = withSuffix('', suffix);

  /* ---------- stamp every PDF ---------- */
  const stampOne = async (lib, file, pngBytes) => {
    const doc = await openPdf(lib, file);
    const rad = (angle * Math.PI) / 180;
    const alpha = opacity / 100;

    // A page can be stored sideways (scans often are) or cropped: measure it the way it is seen, then turn the
    // spot and the angle back to how it is stored.
    const seen = (page) => {
      const box = page.getCropBox();
      const turn = ((page.getRotation().angle % 360) + 360) % 360;
      const side = turn === 90 || turn === 270;
      const toPage = (x, y) => {
        if (turn === 90) return [box.x + box.width - y, box.y + x];
        if (turn === 180) return [box.x + box.width - x, box.y + box.height - y];
        if (turn === 270) return [box.x + y, box.y + box.height - x];
        return [box.x + x, box.y + y];
      };
      return {
        width: side ? box.height : box.width,
        height: side ? box.width : box.height,
        rotate: lib.degrees(angle + turn),
        // pdf-lib rotates around the item's bottom-left point, so shift it so the item's centre lands on (cx, cy)
        anchor: (cx, cy, iw, ih) => {
          const [x, y] = toPage(
            cx - (iw / 2) * Math.cos(rad) + (ih / 2) * Math.sin(rad),
            cy - (iw / 2) * Math.sin(rad) - (ih / 2) * Math.cos(rad),
          );
          return { x, y };
        },
      };
    };

    if (mode === 'image') {
      const png = await doc.embedPng(pngBytes.bytes);
      doc.getPages().forEach((page) => {
        const { width, height, rotate, anchor } = seen(page);
        const iw = width * (logoSize / 100);
        const ih = iw * (pngBytes.h / pngBytes.w);
        placeSpots(layout, width, height, iw, ih, true, angle, { x: posX, y: posY }).forEach(([cx, cy]) => {
          const { x, y } = anchor(cx, cy, iw, ih);
          page.drawImage(png, { x, y, width: iw, height: ih, opacity: alpha, rotate });
        });
      });
    } else {
      const font = await doc.embedFont(lib.StandardFonts[fontKey(family, bold, italic)]);
      const [r, g, bl] = hexToRgb(color);
      const tw = font.widthOfTextAtSize(text, size);
      const th = size * 0.7;
      doc.getPages().forEach((page) => {
        const { width, height, rotate, anchor } = seen(page);
        placeSpots(layout, width, height, tw, size, true, angle, { x: posX, y: posY }).forEach(([cx, cy]) => {
          const { x, y } = anchor(cx, cy, tw, th);
          page.drawText(text, { x, y, size, font, color: lib.rgb(r, g, bl), opacity: alpha, rotate });
        });
      });
    }
    const bytes = await doc.save();
    return { blob: new Blob([bytes], { type: 'application/pdf' }), pages: doc.getPageCount() };
  };

  const apply = async () => {
    if (!files.length) return;
    if (mode === 'text') {
      if (!text.trim()) {
        setMsg({ err: true, text: 'Type the watermark text first.' });
        return;
      }
      if (!LATIN.test(text)) {
        setMsg({ err: true, text: 'Only English letters, numbers and common symbols are supported in the watermark text.' });
        return;
      }
    } else if (!logo) {
      setMsg({ err: true, text: 'Choose the photo or logo to use as the watermark.' });
      return;
    }
    setBusy('Starting...');
    setMsg(null);
    setResults(null);
    try {
      const lib = await loadPdfLib();
      let pngBytes = null;
      if (mode === 'image') {
        // Re-draw through a canvas as PNG: keeps transparency and fixes phone-photo rotation
        const src = logo.img;
        const k = Math.min(1, 1600 / Math.max(src.naturalWidth, src.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(src.naturalWidth * k);
        c.height = Math.round(src.naturalHeight * k);
        c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
        const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
        pngBytes = { bytes: new Uint8Array(await blob.arrayBuffer()), w: c.width, h: c.height };
      }
      const out = [];
      const failedNames = [];
      for (let i = 0; i < files.length; i += 1) {
        setBusy(`Adding watermark ${i + 1} / ${files.length}...`);
        try {
          out.push({ id: files[i].id, ...(await stampOne(lib, files[i].file, pngBytes)) });
        } catch {
          failedNames.push(files[i].file.name);
        }
      }
      setResults(out);
      if (failedNames.length) {
        setMsg({ err: true, text: `Could not open: ${failedNames.join(', ')} (maybe password-protected). The rest are done.` });
      }
    } catch (e) {
      setMsg({ err: true, text: `Could not add the watermark: ${e.message || 'unknown error'}` });
    } finally {
      setBusy('');
    }
  };

  const downloadAll = () => {
    results.forEach((r, i) => setTimeout(() => downloadBlob(r.blob, finalName(r.id)), i * 350));
    setMsg({ ok: true, text: `${results.length} PDF${results.length === 1 ? '' : 's'} downloading...` });
  };

  const done = useRef(null);
  useEffect(() => {
    if (results?.length) done.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [results]);

  const viewed = viewing !== null && results ? results.find((r) => r.id === viewing) : null;

  return (
    <div className="tl-panel">
      <h2>PDF Watermark</h2>
      <Steps at={results?.length ? 3 : files.length ? 2 : 1} second="Place it" />
      {files.length === 0 ? (
        <FilePick accept="application/pdf" multiple onFiles={addFiles} label="Tap to choose PDFs" hint="One or many PDF files" />
      ) : (
        <>
          <div className="tl-bar">
            <AddMore accept="application/pdf" onFiles={addFiles} />
            <button type="button" className="tl-link" onClick={forget}>Remove all</button>
          </div>

          <ul className="tl-files">
            {files.map((f, i) => (
              <li key={f.id} className={f === active ? 'is-on' : ''}>
                <button type="button" aria-pressed={f === active} onClick={() => setActiveId(f.id)}>
                  <b>{i + 1}. {f.file.name}</b>
                  <small>{formatBytes(f.file.size)}</small>
                </button>
                <button type="button" className="tl-icon-btn" aria-label={`Remove ${f.file.name}`} onClick={() => removeFile(f.id)}>
                  <ion-icon name="close-outline"></ion-icon>
                </button>
              </li>
            ))}
          </ul>

          <WatermarkStage page={page} paint={paint} mark={mark} onHold={onHold} onMark={onMark} busyText={viewErr || 'Opening the page...'} />
          {pageCount > 1 && (
            <div className="tl-pager">
              <button type="button" className="tl-icon-btn" aria-label="Previous page" disabled={pageNo <= 1} onClick={() => setPageNo(pageNo - 1)}>
                <ion-icon name="chevron-back-outline"></ion-icon>
              </button>
              <span>Page {pageNo} of {pageCount}</span>
              <button type="button" className="tl-icon-btn" aria-label="Next page" disabled={pageNo >= pageCount} onClick={() => setPageNo(pageNo + 1)}>
                <ion-icon name="chevron-forward-outline"></ion-icon>
              </button>
            </div>
          )}
          <p className="tl-tip">
            {mode === 'image' && !logo ? 'Choose the photo or logo below, it then shows on the page.' : layout === 'tiled' ? 'Pinch with two fingers to zoom the page.' : 'Drag the watermark to move it. Two fingers on it resize and turn it, two fingers on the page zoom.'}
          </p>

          <div className="tl-seg">
            <button type="button" className={mode === 'text' ? 'is-on' : ''} onClick={() => setMode('text')}>Text</button>
            <button type="button" className={mode === 'image' ? 'is-on' : ''} onClick={() => setMode('image')}>Photo / Logo</button>
          </div>

          {mode === 'text' ? (
            <>
              <div className="tl-row">
                <input className="tl-input" aria-label="Watermark text" value={text} onChange={(e) => setText(e.target.value)} placeholder="Type the watermark, e.g. your name" />
              </div>
              <div className="tl-swatches">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`tl-swatch ${c === color ? 'is-on' : ''}`}
                    style={{ background: c }}
                    aria-label={`Colour ${c}`}
                    onClick={() => setColor(c)}
                  />
                ))}
              </div>
            </>
          ) : !logo ? (
            <FilePick accept="image/*" onFiles={pickLogo} label="Tap to choose a photo or logo" hint="PNG with a transparent background looks best" />
          ) : (
            <FileCard
              icon="image-outline"
              name={logo.name}
              meta={`${logo.img.naturalWidth} x ${logo.img.naturalHeight}px`}
              accept="image/*"
              onFiles={pickLogo}
              addLabel="Change"
            />
          )}

          <label className="tl-slide">
            Size
            {mode === 'text'
              ? <input type="range" min="8" max="200" value={size} onChange={(e) => setSize(Number(e.target.value))} />
              : <input type="range" min="5" max="100" value={logoSize} onChange={(e) => setLogoSize(Number(e.target.value))} />}
            <b>{mode === 'text' ? size : `${logoSize}%`}</b>
          </label>
          <label className="tl-slide">
            Darkness
            <input type="range" min="5" max="100" value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} />
            <b>{opacity}%</b>
          </label>
          <label className="tl-slide">
            Turn
            <input type="range" min="0" max="359" value={angle} onChange={(e) => setAngle(tidyAngle(Number(e.target.value)))} />
            <b>{angle}°</b>
          </label>

          <div className="tl-seg">
            <button type="button" className={layout !== 'tiled' ? 'is-on' : ''} onClick={() => layout === 'tiled' && setLayout('center')}>One</button>
            <button type="button" className={layout === 'tiled' ? 'is-on' : ''} onClick={() => setLayout('tiled')}>All over the page</button>
          </div>

          <details className="tl-extra">
            <summary>More: place, font and file name</summary>
            {layout !== 'tiled' && (
              <>
                <p className="tl-label">Place</p>
                <div className="tl-places">
                  {PLACES.map(([label, x, y]) => (
                    <button
                      key={label}
                      type="button"
                      aria-label={label}
                      title={label}
                      className={(layout === 'center' ? x === 50 && y === 50 : layout === 'custom' && Math.abs(posX - x) < 2 && Math.abs(posY - y) < 2) ? 'is-on' : ''}
                      onClick={() => {
                        setPosX(x);
                        setPosY(y);
                        setLayout('custom');
                      }}
                    />
                  ))}
                </div>
              </>
            )}
            {mode === 'text' && (
              <>
                <p className="tl-label">Font</p>
                <div className="tl-seg">
                  {Object.entries(FONTS).map(([key, f]) => (
                    <button key={key} type="button" className={family === key ? 'is-on' : ''} style={{ fontFamily: f.css }} onClick={() => setFamily(key)}>
                      {f.label.split(' ')[0]}
                    </button>
                  ))}
                </div>
                <div className="tl-chips">
                  <button type="button" className={`tl-chipbtn ${bold ? 'is-on' : ''}`} aria-pressed={bold} onClick={() => setBold(!bold)}><b>Bold</b></button>
                  <button type="button" className={`tl-chipbtn ${italic ? 'is-on' : ''}`} aria-pressed={italic} onClick={() => setItalic(!italic)}><i>Italic</i></button>
                </div>
              </>
            )}
            <div className="tl-field">
              <label>Added at the end of the file name</label>
              <input className="tl-input" value={suffix} placeholder="e.g. -watermarked" onChange={(e) => setSuffix(e.target.value)} />
            </div>
          </details>

          {results && results.length > 0 && <div className="tl-outs">
            <p className="tl-outs-head">
              {results.length > 1 ? 'Your PDFs are ready' : 'Your PDF is ready'}
            </p>
            {files.filter((f) => results.some((x) => x.id === f.id)).map((f, i) => {
              const res = results.find((x) => x.id === f.id);
              return (
                <div className={`tl-pdfcard ${res ? 'is-ready' : ''}`} key={f.id}>
                  <div className="tl-pdfcard-top">
                    <span className="tl-pdfcard-no">{i + 1}</span>
                    <input
                      className="tl-input"
                      value={nameFor(f.id)}
                      aria-label={`Name of PDF ${i + 1}`}
                      onChange={(e) => setNames({ ...names, [f.id]: e.target.value })}
                    />
                    {res && (
                      <>
                        <button type="button" className="tl-view-btn" aria-label="Open full screen" title="Open full screen" onClick={() => setViewing(f.id)}>
                          <ion-icon name="scan-outline"></ion-icon>
                        </button>
                        <button type="button" className="tl-dl-btn" aria-label="Download" onClick={() => downloadBlob(res.blob, finalName(f.id))}>
                          <DownloadIcon />
                        </button>
                      </>
                    )}
                  </div>
                  <p className="tl-pdfcard-meta">
                    {res && <span className="tl-chip-soft">{res.pages} page{res.pages === 1 ? '' : 's'}</span>}
                    {res && <span className="tl-chip-soft is-size">{formatBytes(res.blob.size)}</span>}
                    <span className="tl-pdfcard-saved-name" title={finalName(f.id)}>{finalName(f.id)}</span>
                  </p>
                  {i < 6 && <PageStrip file={res.blob} name={finalName(f.id)} max={8} />}
                </div>
              );
            })}
          </div>}

          {!results?.length ? (
            <button type="button" className="tl-btn is-main tl-go" disabled={!!busy} onClick={apply}>
              <ion-icon name="water-outline"></ion-icon> {busy || `Add watermark${files.length > 1 ? ` to ${files.length} PDFs` : ''}`}
            </button>
          ) : (
            <div className="tl-ready-more" ref={done}>
              <button type="button" className="tl-btn is-main is-download" onClick={downloadAll}>
                <DownloadIcon /> Download{results.length > 1 ? ` all (${results.length})` : ''}
              </button>
              <MoreActions files={results.map((r) => ({ blob: r.blob, name: finalName(r.id) }))} from="watermark" onMessage={(t) => setMsg({ ok: true, text: t })} />
            </div>
          )}

          <p className="tl-keepnote">
            <ion-icon name="save-outline"></ion-icon>
            <span>{restored ? 'Your last files were restored. ' : ''}Saved on this device, so a refresh will not lose them.</span>
          </p>

          {viewed && (
            <PdfViewer
              file={viewed.blob}
              name={nameFor(viewed.id)}
              suffix={shownSuffix}
              onRename={(v) => setNames({ ...names, [viewed.id]: v })}
              onClose={() => setViewing(null)}
            />
          )}
        </>
      )}
      {msg && <p className={`tl-msg ${msg.ok ? 'is-ok' : ''} ${msg.err ? 'is-err' : ''}`}>{msg.text}</p>}
    </div>
  );
}
