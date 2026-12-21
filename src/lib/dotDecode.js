/**
 * Reads the faint dot row (see traceMark.js) back from a picture of a Micro sheet page.
 *   decodeDots(file) -> Promise<string>   the code, or '' when no row could be read
 * The picture should be sharp and big (a full-size screenshot of the page or a page of the downloaded PDF). A small, blurry or
 * strongly compressed picture loses the dots: then the other ways (the printed code, the copied text) have to be used.
 */
import { DOT_SLOTS, DOT_SYNC, bitsToCode } from './traceMark';

const MAX_SIDE = 4200;

export function boxBlur(gray, w, h, r) {
  // integral image
  const W = w + 1;
  const sum = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y += 1) {
    let row = 0;
    for (let x = 0; x < w; x += 1) {
      row += gray[y * w + x];
      sum[(y + 1) * W + x + 1] = sum[y * W + x + 1] + row;
    }
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x += 1) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w, x + r + 1);
      const area = (x1 - x0) * (y1 - y0);
      out[y * w + x] = (sum[y1 * W + x1] - sum[y0 * W + x1] - sum[y1 * W + x0] + sum[y0 * W + x0]) / area;
    }
  }
  return out;
}

/** the centres of all small, faint dark specks */
export function findSpecks(gray, w, h, radius = 5) {
  const bg = boxBlur(gray, w, h, radius);
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < mask.length; i += 1) {
    const d = gray[i] - bg[i];
    if (d < -3 && d > -80) mask[i] = 1;
  }
  const seen = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  const specks = [];
  for (let i = 0; i < mask.length; i += 1) {
    if (!mask[i] || seen[i]) continue;
    let sp = 0;
    stack[sp++] = i;
    seen[i] = 1;
    let area = 0;
    let sx = 0;
    let sy = 0;
    let minX = w;
    let maxX = 0;
    let minY = h;
    let maxY = 0;
    while (sp) {
      const p = stack[--sp];
      const x = p % w;
      const y = (p - x) / w;
      area += 1;
      sx += x;
      sy += y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (area > 500) {
        // far too big for a dot: finish this part quickly
        sp = 0;
        break;
      }
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const q = ny * w + nx;
          if (mask[q] && !seen[q]) {
            seen[q] = 1;
            stack[sp++] = q;
          }
        }
      }
    }
    if (area >= 1 && area <= 400 && maxX - minX <= 22 && maxY - minY <= 22) specks.push({ x: sx / area, y: sy / area });
  }
  return specks;
}

/** try to read the 65 places of one row of specks (sorted by x): every code that fits is returned */
function readRow(row) {
  const found = [];
  for (let i = 0; i < row.length - 1; i += 1) {
    const p = row[i + 1].x - row[i].x; // the two first places are both dots: their distance is the pitch
    if (p < 2.2 || p > 40) continue;
    const x0 = row[i].x;
    const near = (x, tol) => row.find((s) => Math.abs(s.x - x) <= tol);
    const end = near(x0 + (DOT_SLOTS - 1) * p, p * 3);
    if (!end) continue;
    const pitch = (end.x - x0) / (DOT_SLOTS - 1); // sharper: measured over the whole row
    if (Math.abs(pitch - p) > p * 0.15) continue;
    const bits = [];
    for (let k = 0; k < DOT_SLOTS; k += 1) bits.push(near(x0 + k * pitch, pitch * 0.35) ? 1 : 0);
    if (DOT_SYNC.some((b, k) => bits[k] !== b) || bits[DOT_SLOTS - 1] !== 1) continue;
    // the specks of this row must sit on the places: a few strangers are fine (text), many mean this is not our row
    const span = row.filter((sp) => sp.x >= x0 - pitch * 0.5 && sp.x <= x0 + (DOT_SLOTS - 1) * pitch + pitch * 0.5);
    const off = (sp) => Math.abs((sp.x - x0) / pitch - Math.round((sp.x - x0) / pitch));
    const strangers = span.filter((sp) => off(sp) > 0.3).length;
    const onPlace = span.length - strangers;
    const ones = bits.filter(Boolean).length;
    if (ones < 16 || strangers > 1 || Math.abs(onPlace - ones) > 1) continue;
    const code = bitsToCode(bits.slice(4, 64).join(''));
    if (code) found.push(bits.slice(4, 64).join(''));
  }
  return found;
}

/** the codes read from the dot rows of a picture, the likeliest first ([] when none could be read). The server decides which one is real. */
export async function decodeDots(file) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * scale));
  const h = Math.max(1, Math.round(bmp.height * scale));
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;
  const gray = new Float32Array(w * h);
  for (let i = 0; i < gray.length; i += 1) gray[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
  // the dot is small next to its surroundings: look at several sizes of "surroundings", because the size of the dots in the picture is not known
  const readings = []; // every 60-bit reading that fits
  [4, 8, 16].forEach((radius) => {
    const specks = findSpecks(gray, w, h, radius).sort((a, b) => a.y - b.y);
    // rows: specks with nearly the same height
    const rows = [];
    specks.forEach((s) => {
      const last = rows[rows.length - 1];
      if (last && Math.abs(s.y - last.y) <= 1.8) {
        last.items.push(s);
        last.y = (last.y * (last.items.length - 1) + s.y) / last.items.length;
      } else rows.push({ y: s.y, items: [s] });
    });
    rows
      .filter((r) => r.items.length >= 12)
      .forEach((r) => readRow(r.items.slice().sort((a, b) => a.x - b.x)).forEach((bits) => readings.push(bits)));
  });
  if (!readings.length) return [];
  // the same code is on every row: a bit that most readings agree on wins (a few wrong bits in single rows do not matter)
  let majority = '';
  for (let k = 0; k < 60; k += 1) majority += readings.filter((b) => b[k] === '1').length * 2 > readings.length ? '1' : '0';
  const votes = {};
  votes[bitsToCode(majority)] = readings.length + 1; // listed first
  readings.forEach((b) => {
    const c = bitsToCode(b);
    votes[c] = (votes[c] || 0) + 1;
  });
  return Object.entries(votes)
    .sort((a, b) => b[1] - a[1])
    .map(([code]) => code);
}
