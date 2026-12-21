/**
 * A note as a PDF the student can share: A4 pages drawn on a canvas (so every script, Hindi included, comes out right)
 * and put into a PDF. Works on the phone, nothing is sent anywhere.
 */
import { loadPdfLib } from './cdn';
import { htmlToBlocks } from './noteHtml';

const W = 794;
const H = 1123;
const M = 56;
const S = 2; // sharpness
const FONT = "'Plus Jakarta Sans', system-ui, -apple-system, 'Segoe UI', Roboto, 'Noto Sans', 'Noto Sans Devanagari', sans-serif";
const font = (size, b, i) => `${i ? 'italic ' : ''}${b ? '800 ' : '500 '}${size}px ${FONT}`;

export async function makeNotePdf({ name, html, pages: pageList, written }) {
  const sheets = Array.isArray(pageList) && pageList.length ? pageList : [html || ''];
  try {
    await document.fonts?.load?.(`800 16px "Plus Jakarta Sans"`);
    await document.fonts?.load?.(`500 16px "Plus Jakarta Sans"`);
  } catch {
    /* the system font is used */
  }
  const pages = [];
  let ctx;
  let y = M;
  const newPage = () => {
    const canvas = document.createElement('canvas');
    canvas.width = W * S;
    canvas.height = H * S;
    ctx = canvas.getContext('2d');
    ctx.scale(S, S);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.textBaseline = 'alphabetic';
    pages.push(canvas);
    y = M;
  };
  newPage();

  // title, the day it was written, a line
  ctx.font = font(28, true, false);
  ctx.fillStyle = '#09090b';
  const title = String(name || 'Note');
  let shown = title;
  while (ctx.measureText(shown).width > W - 2 * M && shown.length > 3) shown = `${shown.slice(0, -2)}…`;
  ctx.fillText(shown, M, y + 28);
  y += 40;
  if (written) {
    ctx.font = font(12, false, false);
    ctx.fillStyle = '#71717a';
    const label = `Written ${written}`;
    ctx.fillText(label, W - M - ctx.measureText(label).width, y + 12);
    y += 18;
  }
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(M, y, 64, 3);
  ctx.fillStyle = '#e4e4e7';
  ctx.fillRect(M + 64, y + 1, W - 2 * M - 64, 1);
  y += 26;

  const layoutBlock = (block) => {
    const isH = block.type === 'h';
    const size = isH ? 22 : 16;
    const lh = Math.round(size * 1.55);
    const indent = block.type === 'li' ? 26 : 0;
    const maxW = W - 2 * M - indent;
    if (isH && y > M + 80) y += 8;
    const toks = [];
    block.runs.forEach((r) => {
      r.t.split(/(\n|[ \t]+)/).forEach((p) => {
        if (p !== '') toks.push({ t: p, b: r.b || isH, i: r.i, u: r.u });
      });
    });
    const lines = [];
    let line = [];
    let w = 0;
    const pushLine = () => {
      while (line.length && /^\s+$/.test(line[line.length - 1].t)) line.pop();
      lines.push(line);
      line = [];
      w = 0;
    };
    toks.forEach((tk) => {
      if (tk.t === '\n') {
        pushLine();
        return;
      }
      ctx.font = font(size, tk.b, tk.i);
      const tw = ctx.measureText(tk.t).width;
      if (/^\s+$/.test(tk.t)) {
        if (line.length) {
          line.push({ ...tk, w: tw });
          w += tw;
        }
        return;
      }
      if (w + tw > maxW && line.length) pushLine();
      if (tw > maxW) {
        let part = '';
        for (const ch of tk.t) {
          if (ctx.measureText(part + ch).width > maxW && part) {
            line.push({ ...tk, t: part, w: ctx.measureText(part).width });
            pushLine();
            part = ch;
          } else {
            part += ch;
          }
        }
        if (part) {
          const pw = ctx.measureText(part).width;
          line.push({ ...tk, t: part, w: pw });
          w += pw;
        }
        return;
      }
      line.push({ ...tk, w: tw });
      w += tw;
    });
    if (line.length || !lines.length) pushLine();
    lines.forEach((ln, idx) => {
      if (y + lh > H - M - 24) newPage();
      const base = y + size;
      if (idx === 0 && block.mark) {
        ctx.font = font(size, true, false);
        ctx.fillStyle = '#dc2626';
        ctx.fillText(block.mark, M + indent - 20, base);
      }
      let x = M + indent;
      ln.forEach((tk) => {
        ctx.font = font(size, tk.b, false);
        ctx.fillStyle = isH ? '#09090b' : '#27272a';
        if (tk.i) {
          // italic is drawn slanted by hand, so it shows even where the font has no italic
          ctx.save();
          ctx.translate(x, base);
          ctx.transform(1, 0, -0.2, 1, 0, 0);
          ctx.fillText(tk.t, 0, 0);
          ctx.restore();
        } else {
          ctx.fillText(tk.t, x, base);
        }
        if (tk.u) ctx.fillRect(x, base + 2, tk.w, 1);
        x += tk.w;
      });
      y += lh;
    });
    y += isH ? 6 : 4;
  };
  sheets.forEach((h, i) => {
    if (i > 0) newPage(); // every page of the note starts on a sheet of its own
    htmlToBlocks(h).forEach(layoutBlock);
  });

  // footer on every page
  pages.forEach((canvas, i) => {
    const c = canvas.getContext('2d');
    c.font = font(11, false, false);
    c.fillStyle = '#a1a1aa';
    const label = `PREMium Mind  ·  My Store  ·  ${i + 1} / ${pages.length}`;
    c.fillText(label, (W - c.measureText(label).width) / 2, H - 30);
  });

  const { PDFDocument } = await loadPdfLib();
  const doc = await PDFDocument.create();
  for (const canvas of pages) {
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.92)); // eslint-disable-line no-await-in-loop
    const img = await doc.embedJpg(await blob.arrayBuffer()); // eslint-disable-line no-await-in-loop
    const page = doc.addPage([595.28, 841.89]);
    page.drawImage(img, { x: 0, y: 0, width: 595.28, height: 841.89 });
  }
  try {
    doc.setTitle(String(name || 'Note'));
  } catch {
    /* title is optional */
  }
  return new Blob([await doc.save()], { type: 'application/pdf' });
}
