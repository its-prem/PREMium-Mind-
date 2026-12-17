/**
 * The admit card details as a one page A4 PDF, made on the student's device. It is deliberately NOT a copy of JUT's
 * admit card (no logo or signatures) and says so: the copy for the exam centre comes from JUT's page.
 */
import { loadPdfLib } from './cdn';
import { saveFile } from './saveFile';

// the built-in PDF fonts only know Latin letters
const latin = (v) => String(v || '').replace(/[\u2013\u2014]/g, '-').replace(/[\u2018\u2019]/g, "'").replace(/[^\x20-\x7e\xa0-\xff]/g, ' ').replace(/\s+/g, ' ').trim();

export async function saveAdmitPdf(card) {
  const { PDFDocument, StandardFonts, rgb } = await loadPdfLib();
  const doc = await PDFDocument.create();
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.06, 0.09, 0.16);
  const grey = rgb(0.42, 0.45, 0.52);
  const red = rgb(0.86, 0.15, 0.15);
  const M = 40;
  const W = 595 - M * 2;
  let page = doc.addPage([595, 842]);
  let y = 800;

  const wrap = (text, font, size, width) => {
    const lines = [''];
    for (const word of latin(text).split(' ')) {
      const next = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) > width && lines[lines.length - 1]) lines.push(word);
      else lines[lines.length - 1] = next;
    }
    return lines;
  };
  const put = (text, x, atY, { font = normal, size = 10, color = ink } = {}) => page.drawText(latin(text), { x, y: atY, size, font, color });
  const need = (height) => {
    if (y - height > M) return;
    page = doc.addPage([595, 842]);
    y = 800;
  };

  put('Admit card details', M, y, { font: bold, size: 18 });
  put('PREMium Mind', 595 - M - bold.widthOfTextAtSize('PREMium Mind', 11), y + 4, { font: bold, size: 11, color: red });
  y -= 18;
  put('Jharkhand University of Technology, Ranchi', M, y, { color: grey });
  y -= 16;
  put('This is NOT the official admit card. Carry the official copy printed from JUT to the exam centre.', M, y, { font: bold, size: 9, color: red });
  y -= 12;
  page.drawLine({ start: { x: M, y }, end: { x: 595 - M, y }, thickness: 1, color: red });
  y -= 24;

  const top = y;
  let textWidth = W;
  if (card.photo) {
    try {
      const bytes = Uint8Array.from(atob(card.photo.replace(/\s/g, '')), (c) => c.charCodeAt(0));
      const image = bytes[0] === 0x89 ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
      const fit = image.scaleToFit(92, 108);
      page.drawImage(image, { x: 595 - M - fit.width, y: top - fit.height + 10, width: fit.width, height: fit.height });
      textWidth = W - 110;
    } catch {
      /* a photo that cannot be read is left out */
    }
  }
  const rows = [
    ['Name', card.name],
    ["Father's name", card.father],
    ['Registration No.', card.reg],
    ['Exam', card.exam],
    ['Branch', card.branch],
    ['Institute', card.institute],
    ['Exam centre', card.center],
  ].filter(([, value]) => value);
  for (const [label, value] of rows) {
    const lines = wrap(value, bold, 10.5, textWidth - 100);
    put(label, M, y, { color: grey, size: 9.5 });
    lines.forEach((line, i) => put(line, M + 100, y - i * 14, { font: bold, size: 10.5 }));
    y -= lines.length * 14 + 7;
  }

  y = Math.min(y, top - 118) - 6;
  need(60);
  put('Subject', M, y, { font: bold, size: 10 });
  put('Date', M + 320, y, { font: bold, size: 10 });
  put('Time', M + 396, y, { font: bold, size: 10 });
  y -= 8;
  for (const sub of card.subjects) {
    const lines = wrap(`${sub.name}${sub.code ? ` [${sub.code}]` : ''}`, normal, 10, 305);
    const times = wrap(sub.time, normal, 9, W - 396);
    const height = Math.max(lines.length, times.length) * 13 + 10;
    need(height);
    page.drawLine({ start: { x: M, y }, end: { x: 595 - M, y }, thickness: 0.5, color: rgb(0.85, 0.87, 0.9) });
    lines.forEach((line, i) => put(line, M, y - 15 - i * 13));
    put(sub.date, M + 320, y - 15, { font: bold });
    times.forEach((line, i) => put(line, M + 396, y - 15 - i * 13, { size: 9 }));
    y -= height;
  }

  const bytes = await doc.save();
  await saveFile(bytes.buffer, `admit-card-details-${latin(card.reg).replace(/\W/g, '')}.pdf`, 'application/pdf');
}
