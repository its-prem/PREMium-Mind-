import React, { useEffect, useState } from 'react';
import { loadPdfLib, formatBytes } from '../lib/cdn';
import { AddMore, FilePick, NameField, Steps, baseName, moveItem, safeName } from './shared';
import SortList from './SortList';
import { useIncoming } from './handoff';
import ResultActions from './ResultActions';

let uid = 1;
const MAX_SIDE = 3000; // keep huge phone photos from making giant PDFs

const loadImage = (url) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('One of the images could not be read.'));
    img.src = url;
  });

/** Image to PDF: many photos -> one PDF, one photo per page. */
export default function ImageToPdfTool() {
  const [items, setItems] = useState([]); // { id, file, url }
  const [wide, setWide] = useState({}); // by id: is the photo wider than tall
  const [pageSize, setPageSize] = useState('a4'); // a4 | fit
  const [margin, setMargin] = useState('small'); // none | small
  const [outName, setOutName] = useState(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [msg, setMsg] = useState(null);

  useEffect(() => () => items.forEach((i) => URL.revokeObjectURL(i.url)), []); // eslint-disable-line

  useEffect(() => setResult(null), [items, pageSize, margin]);

  const add = (list) => {
    const imgs = list.filter((f) => /^image\//.test(f.type));
    setItems((cur) => [...cur, ...imgs.map((f) => ({ id: uid++, file: f, url: URL.createObjectURL(f) }))]);
    setMsg(imgs.length < list.length ? { err: true, text: 'Only image files were added.' } : null);
  };

  useIncoming('img2pdf', add);

  const remove = (id) => {
    const gone = items.find((x) => x.id === id);
    if (gone) URL.revokeObjectURL(gone.url);
    setItems(items.filter((x) => x.id !== id));
  };

  const build = async () => {
    setBusy(true);
    setMsg(null);
    setResult(null);
    try {
      const { PDFDocument } = await loadPdfLib();
      const out = await PDFDocument.create();
      const pad = margin === 'small' ? 24 : 0;
      for (const item of items) {
        const img = await loadImage(item.url);
        const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.naturalWidth * k);
        canvas.height = Math.round(img.naturalHeight * k);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height); // also applies the photo's rotation
        const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.92));
        const jpg = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));

        let pw;
        let ph;
        if (pageSize === 'fit') {
          pw = canvas.width * 0.75 + pad * 2;
          ph = canvas.height * 0.75 + pad * 2;
        } else if (canvas.width > canvas.height) {
          pw = 842;
          ph = 595;
        } else {
          pw = 595;
          ph = 842;
        }
        const page = out.addPage([pw, ph]);
        const scale = Math.min((pw - pad * 2) / canvas.width, (ph - pad * 2) / canvas.height);
        const dw = canvas.width * scale;
        const dh = canvas.height * scale;
        page.drawImage(jpg, { x: (pw - dw) / 2, y: (ph - dh) / 2, width: dw, height: dh });
      }
      const bytes = await out.save();
      setResult({ blob: new Blob([bytes], { type: 'application/pdf' }), pages: items.length });
    } catch (e) {
      setMsg({ err: true, text: `Could not create the PDF: ${e.message || 'unknown error'}` });
    } finally {
      setBusy(false);
    }
  };

  const shownName = outName ?? (items[0] ? baseName(items[0].file.name) : 'images');

  return (
    <div className="tl-panel">
      <h2>Image to PDF</h2>
      <Steps at={result ? 3 : items.length ? 2 : 1} second="Set pages" />
      {items.length === 0 ? (
        <FilePick accept="image/*" multiple onFiles={add} label="Tap to choose photos" hint="JPG, PNG or WebP, one or many" />
      ) : (
        <>
          <div className="tl-bar">
            <AddMore accept="image/*" onFiles={add} />
            <button type="button" className="tl-link" onClick={() => { items.forEach((i) => URL.revokeObjectURL(i.url)); setItems([]); }}>
              Clear all
            </button>
          </div>
          <SortList
            items={items.map((it) => ({ id: it.id, name: it.file.name, meta: formatBytes(it.file.size), thumb: it.url }))}
            onMove={(from, to) => setItems((cur) => moveItem(cur, from, to))}
            onRemove={remove}
          />
          {items.length > 1 && <p className="tl-tip">Hold the lines on the left and drag to change the page order.</p>}

          <p className="tl-label">Page size</p>
          <div className="tl-seg">
            <button type="button" className={pageSize === 'a4' ? 'is-on' : ''} onClick={() => setPageSize('a4')}>A4 page</button>
            <button type="button" className={pageSize === 'fit' ? 'is-on' : ''} onClick={() => setPageSize('fit')}>Same as photo</button>
          </div>
          <p className="tl-label">White border</p>
          <div className="tl-seg">
            <button type="button" className={margin === 'small' ? 'is-on' : ''} onClick={() => setMargin('small')}>Small</button>
            <button type="button" className={margin === 'none' ? 'is-on' : ''} onClick={() => setMargin('none')}>None</button>
          </div>

          <p className="tl-label">Your pages</p>
          <div className="tl-strip is-sheets">
            {items.map((it, i) => (
              <span key={it.id} className={`tl-sheet ${pageSize === 'a4' ? 'is-a4' : ''} ${margin === 'small' ? 'has-edge' : ''} ${wide[it.id] ? 'is-wide' : ''}`}>
                <img src={it.url} alt="" draggable="false" onLoad={(e) => { const { naturalWidth: w, naturalHeight: h } = e.currentTarget; setWide((cur) => ({ ...cur, [it.id]: w > h })); }} />
                <i>{i + 1}</i>
              </span>
            ))}
          </div>

          <button type="button" className="tl-btn is-main tl-go" disabled={busy} onClick={build}>
            <ion-icon name="images-outline"></ion-icon> {busy ? 'Creating...' : `Create PDF (${items.length} page${items.length === 1 ? '' : 's'})`}
          </button>

          {result && (
            <ResultActions
              from="img2pdf"
              title="Your PDF is ready"
              info={`${result.pages} page${result.pages === 1 ? '' : 's'}, ${formatBytes(result.blob.size)}`}
              files={[{ blob: result.blob, name: safeName(shownName, 'pdf', 'images') }]}
              onRename={setOutName}
              onMessage={(t) => setMsg({ ok: true, text: t })}
            >
              <NameField value={shownName} onChange={setOutName} ext="pdf" placeholder="images" />
            </ResultActions>
          )}
        </>
      )}
      {msg && <p className={`tl-msg ${msg.ok ? 'is-ok' : ''} ${msg.err ? 'is-err' : ''}`}>{msg.text}</p>}
    </div>
  );
}
