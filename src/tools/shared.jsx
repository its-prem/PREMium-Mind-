import React, { useState } from 'react';
import { loadPdfJs, PDF_FONTS } from '../lib/pdfViewer';

/* ======================= PDF helpers ======================= */

export const readBytes = (file) => file.arrayBuffer().then((b) => new Uint8Array(b));

/** Open a PDF for changing. A locked one would come out with unreadable pages, so it is refused with a clear message. */
export async function openPdf(lib, file) {
  let doc;
  try {
    doc = await lib.PDFDocument.load(await readBytes(file), { ignoreEncryption: true });
    doc.getPageCount();
  } catch {
    throw new Error(`"${file.name}" is damaged or is not a real PDF.`);
  }
  if (doc.isEncrypted) throw new Error(`"${file.name}" is locked with a password. Save a copy without the password and choose that.`);
  return doc;
}

export const baseName = (n) => n.replace(/\.[^.]+$/, '');

/** Make a safe file name: remove bad characters, then add our extension once. Other dots stay ("Unit 1.2 notes"). */
export const safeName = (raw, ext, fallback) => {
  const clean = String(raw || '')
    .replace(new RegExp(`\\.${ext}\\s*$`, 'i'), '')
    .replace(/[\\/:*?"<>|]+/g, '')
    .trim();
  return `${clean || fallback}.${ext}`;
};

export function NameField({ value, onChange, ext, placeholder }) {
  return (
    <div className="tl-row">
      <div className="tl-field">
        <label>Save as (file name)</label>
        <div className="tl-name-box">
          <input
            className="tl-input"
            value={value}
            placeholder={placeholder}
            onChange={(e) => onChange(e.target.value)}
          />
          <span className="tl-ext">.{ext}</span>
        </div>
      </div>
    </div>
  );
}

export function FilePick({ accept, multiple, onFiles, label, hint }) {
  const [over, setOver] = useState(false);
  const take = (files) => files.length && onFiles(multiple ? files : files.slice(0, 1));
  return (
    <label
      className={`tl-drop ${over ? 'is-over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        take(Array.from(e.dataTransfer.files || []));
      }}
    >
      <ion-icon name="cloud-upload-outline"></ion-icon>
      <span>{label}</span>
      <small>{hint}</small>
      <input
        type="file"
        accept={accept}
        multiple={multiple}
        onChange={(e) => {
          take(Array.from(e.target.files || []));
          e.target.value = '';
        }}
      />
      <em className="tl-safe"><ion-icon name="lock-closed-outline"></ion-icon> Stays on your phone, never uploaded</em>
    </label>
  );
}

/* ======================= Shared: chosen-file card + size compare ======================= */

export function FileCard({ icon, name, meta, accept, multiple, onFiles, addLabel }) {
  return (
    <div className="tl-filecard">
      <span className="tl-filecard-icon">
        <ion-icon name={icon}></ion-icon>
      </span>
      <div className="tl-filecard-text">
        <b>{name}</b>
        <small>{meta}</small>
      </div>
      <label className="tl-btn is-ghost is-small">
        <ion-icon name="add-circle-outline"></ion-icon> {addLabel}
        <input
          type="file"
          accept={accept}
          multiple={multiple}
          hidden
          onChange={(e) => {
            const files = Array.from(e.target.files || []);
            if (files.length) onFiles(files);
            e.target.value = '';
          }}
        />
      </label>
    </div>
  );
}

const FORM_SIZES = [100, 200, 500, 1024, 2048, 5120]; // the limits most online forms ask for, in KB
const sizeLabel = (kb) => (kb >= 1024 ? `${kb / 1024} MB` : `${kb} KB`);

/** Target size: tap a common limit, or slide / type your own. */
export function TargetSize({ original, kb, setKb }) {
  const maxKb = Math.max(1, Math.floor(original / 1024));
  const chips = FORM_SIZES.filter((n) => n < maxKb).map((n) => [n, sizeLabel(n)]);
  if (maxKb > 3) chips.push([Math.round(maxKb / 2), 'Half']);
  return (
    <div className="tl-target">
      <p className="tl-label">How small should it be?</p>
      <div className="tl-chips">
        {chips.map(([n, label]) => (
          <button key={label} type="button" className={`tl-chipbtn ${Number(kb) === n ? 'is-on' : ''}`} onClick={() => setKb(String(n))}>
            {label}
          </button>
        ))}
      </div>
      <div className="tl-row">
        <input
          type="range"
          min="1"
          max={maxKb}
          value={Math.min(Number(kb) || 1, maxKb)}
          onChange={(e) => setKb(e.target.value)}
          aria-label="Target size slider"
        />
        <label className="tl-kb">
          <input
            className="tl-input"
            inputMode="numeric"
            value={kb}
            aria-label="Target size in KB"
            onChange={(e) => setKb(e.target.value.replace(/[^0-9]/g, ''))}
          />
          KB
        </label>
      </div>
    </div>
  );
}

/** The picture on every Download button: a solid arrow dropping into a tray */
export const DownloadIcon = () => (
  <svg className="tl-dlicon" viewBox="0 0 24 24" aria-hidden="true">
    <path className="is-arrow" d="M9.6 3.8c0-.7.5-1.2 1.2-1.2h2.4c.7 0 1.2.5 1.2 1.2v5h2.5c1 0 1.500 1.100.8 1.900l-4.700 5.100a1.350 1.350 0 0 1-2 0l-4.700-5.100c-.7-.8-.2-1.900.8-1.900h2.500z" fill="currentColor" />
    <path d="M4 16.500v1.700A2.800 2.800 0 0 0 6.800 21h10.400a2.800 2.800 0 0 0 2.800-2.800v-1.700" fill="none" stroke="currentColor" strokeWidth="2.400" strokeLinecap="round" />
  </svg>
);

const STEP_ICONS = [
  'M13 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9zM13 3v6h6M12 12.500v5M9.500 15h5', // a file being added
  'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 0 0 0-5zM8 14.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 0 0 0-5z', // sliders
  'M12 4v10M7.500 10l4.500 4.500l4.500-4.500M4.500 16.500V18a2.500 2.500 0 0 0 2.500 2.500h10a2.500 2.500 0 0 0 2.500-2.500v-1.500', // into the tray
];
/** Where you are: Choose, Set, Save. Three slanted tiles, cut like the bar on top; a finished one gets a tick */
export function Steps({ at, second = 'Set it up' }) {
  return (
    <ol className="tl-steps">
      {['Choose', second, 'Save'].map((label, i) => {
        const done = i + 1 < at;
        const now = i + 1 === at;
        return (
          <li key={label} className={done ? 'is-done' : now ? 'is-now' : ''} aria-current={now ? 'step' : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={done ? 'M5 12.500l4.500 4.500L19 7.500' : STEP_ICONS[i]} /></svg>
            <b>{label}</b>
          </li>
        );
      })}
    </ol>
  );
}

/** "Add more" for the tools that take many files */
export function AddMore({ accept, onFiles, label = 'Add more' }) {
  return (
    <label className="tl-btn is-ghost is-small">
      <ion-icon name="add-circle-outline"></ion-icon> {label}
      <input
        type="file"
        accept={accept}
        multiple
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (files.length) onFiles(files);
          e.target.value = '';
        }}
      />
    </label>
  );
}

/** Draws the pages of a PDF as small pictures, one after the other: onTotal(count), onPage({ n, url }). */
export async function pdfPages(file, { max = 1, width = 110, onTotal, onPage, stopped }) {
  const pdfjs = await loadPdfJs();
  const doc = await pdfjs.getDocument({ ...PDF_FONTS, data: await readBytes(file) }).promise;
  try {
    onTotal?.(doc.numPages);
    for (let n = 1; n <= Math.min(max, doc.numPages) && !stopped?.(); n += 1) {
      const page = await doc.getPage(n);
      const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;
      onPage?.({ n, url: canvas.toDataURL('image/jpeg', 0.8) });
    }
  } finally {
    doc.destroy();
  }
}

/** The first page as a picture and the number of pages. */
export async function pdfGlance(file) {
  const out = {};
  await pdfPages(file, { onTotal: (n) => { out.pages = n; }, onPage: (p) => { out.thumb = p.url; } });
  return out;
}

export const moveItem = (list, from, to) => {
  const next = list.slice();
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};
