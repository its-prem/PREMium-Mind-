/**
 * A PDF page on the Teaching screen. The whole page is drawn once; zooming only stretches that picture, so it follows
 * the hand at once. When the view comes to rest, the part on screen is drawn again at full sharpness on top, so it
 * stays crisp at any zoom without a huge canvas.
 */
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const BASE_PIXELS = 8e6; // the whole page
const REST_MS = 120; // no zoom or scroll for this long: draw the sharp part

export default function TeachingPdfPage({ pdf, page, box, zoom, full, onSize, onSized, onError }) {
  const base = useRef(null);
  const detail = useRef(null);
  const [sheet, setSheet] = useState(null); // { pg, w, h, ratio }: the page that is drawn
  const fitOne = sheet && box.w ? Math.max(0.01, Math.min((box.w - (full ? 0 : 24)) / sheet.w, (box.h - (full ? 0 : 24)) / sheet.h)) : 0;
  const fit = fitOne * zoom;
  const ready = !!(box.w && box.h);

  // draw the whole page off screen, then copy it over in one go (no white flash between pages)
  useEffect(() => {
    if (!ready) return undefined;
    let dead = false;
    let task = null;
    (async () => {
      try {
        const pg = await pdf.getPage(page);
        if (dead) return;
        const size = pg.getViewport({ scale: 1 });
        const want = Math.min((box.w - 24) / size.width, (box.h - 24) / size.height) * Math.max(window.devicePixelRatio || 1, 2) * 1.25;
        const view = pg.getViewport({ scale: Math.min(want, Math.sqrt(BASE_PIXELS / (size.width * size.height))) });
        const draft = document.createElement('canvas');
        draft.width = Math.max(1, Math.floor(view.width));
        draft.height = Math.max(1, Math.floor(view.height));
        const ctx = draft.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, draft.width, draft.height);
        task = pg.render({ canvasContext: ctx, viewport: view });
        await task.promise;
        const out = base.current;
        if (dead || !out) return;
        Object.assign(out, { width: draft.width, height: draft.height });
        out.getContext('2d').drawImage(draft, 0, 0);
        detail.current.hidden = true;
        onSize({ w: size.width, h: size.height });
        setSheet({ pg, w: size.width, h: size.height, ratio: view.width / size.width });
        onError('');
      } catch (e) {
        if (!dead && e?.name !== 'RenderingCancelledException') onError('Could not show this page.');
      }
    })();
    return () => {
      dead = true;
      task?.cancel();
    };
  }, [pdf, page, ready, box.w, box.h]);

  useLayoutEffect(() => {
    if (!fit) return;
    Object.assign(base.current.style, { width: `${Math.floor(sheet.w * fit)}px`, height: `${Math.floor(sheet.h * fit)}px` });
    detail.current.hidden = true; // it belongs to the old size
    onSized();
  }, [sheet, fit]);

  const timer = useRef(0);
  const job = useRef(null);
  const sharpen = useCallback(async () => {
    const out = detail.current;
    const under = base.current;
    if (!out || !under || !fit) return;
    const ratio = Math.max(window.devicePixelRatio || 1, 1.5);
    if (fit * ratio <= sheet.ratio * 1.05) return void (out.hidden = true); // the whole-page picture is sharp enough
    const a = under.getBoundingClientRect();
    const b = under.parentElement.parentElement.getBoundingClientRect();
    const left = Math.max(0, Math.floor(b.left - a.left));
    const top = Math.max(0, Math.floor(b.top - a.top));
    const width = Math.ceil(Math.min(a.width, b.right - a.left)) - left;
    const height = Math.ceil(Math.min(a.height, b.bottom - a.top)) - top;
    if (width < 1 || height < 1) return;
    const draft = document.createElement('canvas');
    draft.width = Math.round(width * ratio);
    draft.height = Math.round(height * ratio);
    const ctx = draft.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, draft.width, draft.height);
    job.current?.cancel();
    const task = sheet.pg.render({ canvasContext: ctx, viewport: sheet.pg.getViewport({ scale: fit * ratio }), transform: [1, 0, 0, 1, -left * ratio, -top * ratio] });
    job.current = task;
    try {
      await task.promise;
    } catch {
      return; // cancelled by a newer one
    }
    if (job.current !== task || !detail.current) return;
    Object.assign(out, { width: draft.width, height: draft.height });
    out.getContext('2d').drawImage(draft, 0, 0);
    Object.assign(out.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
    out.hidden = false;
  }, [sheet, fit]);

  useEffect(() => {
    if (!sheet) return undefined;
    const view = base.current.parentElement.parentElement; // the part that scrolls
    const later = () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(sharpen, REST_MS);
    };
    later();
    view.addEventListener('scroll', later, { passive: true });
    return () => {
      view.removeEventListener('scroll', later);
      clearTimeout(timer.current);
      job.current?.cancel();
      job.current = null;
    };
  }, [sharpen]);

  return (
    <>
      <canvas ref={base} />
      <canvas ref={detail} className="tch-detail" hidden />
    </>
  );
}
