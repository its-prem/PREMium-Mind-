import React, { useEffect, useRef, useState } from 'react';
import PdfViewer from './PdfViewer';
import { loadPdfJs } from '../lib/pdfViewer';
import { readBytes } from './shared';

const MAX_THUMBS = 120;

/**
 * Shows every page of a PDF as a small numbered thumbnail, so you can see the
 * page numbers while choosing ranges. With onPick(page) a tap chooses the page and a corner button opens it. Calls onCount(totalPages) once known, or onFail(message) when the PDF cannot be opened.
 */
export default function PdfPreview({ file, onCount, onFail, highlight = [], onPick }) {
  const [pages, setPages] = useState([]); // [{ n, url }]
  const [total, setTotal] = useState(0);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [startPage, setStartPage] = useState(1);
  const cb = useRef(onCount);
  cb.current = onCount;
  const failed = useRef(onFail);
  failed.current = onFail;

  useEffect(() => {
    let dead = false;
    setPages([]);
    setTotal(0);
    setError('');
    (async () => {
      try {
        const pdfjs = await loadPdfJs();
        const doc = await pdfjs.getDocument({ data: (await readBytes(file)).slice() }).promise;
        if (dead) return;
        setTotal(doc.numPages);
        cb.current?.(doc.numPages);
        const count = Math.min(doc.numPages, MAX_THUMBS);
        for (let n = 1; n <= count; n += 1) {
          const page = await doc.getPage(n);
          const base = page.getViewport({ scale: 1 });
          const view = page.getViewport({ scale: 190 / base.width });
          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(view.width);
          canvas.height = Math.floor(view.height);
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: view }).promise;
          if (dead) return;
          const url = canvas.toDataURL('image/jpeg', 0.7);
          setPages((cur) => [...cur, { n, url }]);
        }
      } catch (e) {
        if (dead) return;
        const text = /password/i.test(`${e.name} ${e.message}`)
          ? `"${file.name}" is locked with a password. Save a copy without the password and choose that.`
          : `"${file.name}" is damaged or is not a real PDF.`;
        setError(text);
        failed.current?.(text);
      }
    })();
    return () => {
      dead = true;
    };
  }, [file]);

  const marked = new Set(highlight);
  const openAt = (n) => {
    setStartPage(n);
    setOpen(true);
  };

  return (
    <div className="tl-pdfprev">
      <p className="tl-pdfprev-head">
        {error ? error : total ? `${total} page${total === 1 ? '' : 's'}` : 'Opening PDF...'}
        {total > MAX_THUMBS && ` (showing first ${MAX_THUMBS})`}
      </p>
      {open && <PdfViewer file={file} name={file.name} startPage={startPage} onClose={() => setOpen(false)} />}
      <div className="tl-pdfprev-grid">
        {pages.map((p) => (
          <figure key={p.n} className={marked.has(p.n) ? 'is-marked' : ''}>
            <button
              type="button"
              className="tl-page-pic"
              aria-label={onPick ? `Page ${p.n}` : `Open page ${p.n} full screen`}
              aria-pressed={onPick ? marked.has(p.n) : undefined}
              onClick={() => (onPick ? onPick(p.n) : openAt(p.n))}
            >
              <img src={p.url} alt="" draggable="false" />
              {marked.has(p.n) && <ion-icon name="checkmark-circle"></ion-icon>}
            </button>
            {onPick && (
              <button type="button" className="tl-page-open" aria-label={`Open page ${p.n} full screen`} onClick={() => openAt(p.n)}>
                <ion-icon name="scan-outline"></ion-icon>
              </button>
            )}
            <figcaption>{p.n}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
