/**
 * The small preview of a file in the Teaching history: a PDF's first page, or a PowerPoint's own preview picture
 * (when it has none, its first slide is drawn small).
 */
import React, { useEffect, useRef, useState } from 'react';
import { loadPdfJs, PDF_FONTS } from '../../lib/pdfViewer';
import Icon from '../Icon';

const WIDTH = 240;
const cache = new Map(); // item key + time → picture, so the list does not redraw while the page is open

async function pdfPicture(blob) {
  const pdfjs = await loadPdfJs();
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), ...PDF_FONTS }).promise;
  try {
    const page = await pdf.getPage(1);
    const view = page.getViewport({ scale: WIDTH / page.getViewport({ scale: 1 }).width });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(view.width);
    canvas.height = Math.floor(view.height);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: view }).promise;
    return canvas.toDataURL('image/jpeg', 0.75);
  } finally {
    pdf.destroy();
  }
}

async function savedPicture(blob) {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const file = zip.file(/^docProps\/thumbnail\.(jpe?g|png)$/i)[0];
  return file ? `data:image/${/png$/i.test(file.name) ? 'png' : 'jpeg'};base64,${await file.async('base64')}` : '';
}

async function drawSlide(blob, el) {
  const { init } = await import('pptx-preview');
  const holder = document.createElement('div');
  const width = el.clientWidth || 160;
  const viewer = init(holder, { width, height: (width * 9) / 16, mode: 'slide' });
  const pptx = await viewer.load(await blob.arrayBuffer());
  const height = (width * pptx.height) / pptx.width;
  viewer.options.height = height;
  viewer.htmlRender.options.viewPort.height = height;
  Object.assign(viewer.wrapper.style, { height: `${height}px`, overflow: 'hidden', margin: '0', position: 'relative' });
  el.replaceChildren(holder);
  el.style.height = `${Math.round(height)}px`; // its content is positioned, so the box needs its own height
  viewer.renderSingleSlide(0);
}

export default function TeachingThumb({ item }) {
  const id = `${item.key}|${item.opened}`;
  const [url, setUrl] = useState(() => cache.get(id) || '');
  const slide = useRef(null);

  useEffect(() => {
    if (cache.get(id)) return undefined;
    let dead = false;
    (async () => {
      try {
        const isPdf = /\.pdf$/i.test(item.name);
        const picture = await (isPdf ? pdfPicture(item.blob) : savedPicture(item.blob));
        if (dead) return;
        if (picture) {
          cache.set(id, picture);
          setUrl(picture);
        } else if (slide.current) {
          await drawSlide(item.blob, slide.current);
        }
      } catch {
        /* a file that cannot be drawn keeps the plain icon */
      }
    })();
    return () => {
      dead = true;
    };
  }, [id]);

  return (
    <span className="tch-thumb">
      <Icon name="book" size={26} />
      {url ? <img src={url} alt="" /> : <span ref={slide} className="tch-slide" />}
    </span>
  );
}
