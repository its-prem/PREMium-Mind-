/**
 * The student's secret code (made by the server, server/pm_trace.php) hidden in two more ways, besides the tiny printed code:
 *   1. zero-width characters inside the question text: invisible, but they come along when the text is copied;
 *   2. a row of very faint dots on the page: invisible, but a high-resolution picture of the page shows them.
 * The admin "Leak check" page reads both back (see dotDecode.js for the dots). The same rules are written once more inside
 * src/microsheet/microsheet.html (it is a stand-alone page): keep the two in step.
 */

export const TRACE_ALPHA = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** "K7M2-9QXA-TR4B" -> 60 bits as a string of 0 and 1 ('' when the code is not well formed) */
export function codeToBits(code) {
  const c = String(code || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
  if (c.length !== 12) return '';
  let bits = '';
  for (const ch of c) {
    const p = TRACE_ALPHA.indexOf(ch);
    if (p < 0) return '';
    bits += p.toString(2).padStart(5, '0');
  }
  return bits;
}

/** 60 bits -> "K7M2-9QXA-TR4B" */
export function bitsToCode(bits) {
  if (!/^[01]{60}$/.test(bits)) return '';
  let out = '';
  for (let i = 0; i < 60; i += 5) out += TRACE_ALPHA[parseInt(bits.slice(i, i + 5), 2)];
  return `${out.slice(0, 4)}-${out.slice(4, 8)}-${out.slice(8, 12)}`;
}

// ---- 1. zero-width characters:  joiner + 60 x (0 = zero-width space, 1 = zero-width non-joiner) + joiner
const ZW0 = '\u200B';
const ZW1 = '\u200C';
const ZWM = '\u200D';

/** the invisible mark of a code ('' when the code is empty) */
export function zwEncode(code) {
  const bits = codeToBits(code);
  if (!bits) return '';
  return ZWM + bits.replace(/0/g, ZW0).replace(/1/g, ZW1) + ZWM;
}

/** the code hidden in a text that was copied from the page, or '' */
export function zwExtract(text) {
  const found = {};
  const re = /\u200D([\u200B\u200C]{60})\u200D/g;
  let m;
  while ((m = re.exec(String(text || '')))) {
    const code = bitsToCode(m[1].replace(new RegExp(ZW0, 'g'), '0').replace(new RegExp(ZW1, 'g'), '1'));
    if (code) found[code] = (found[code] || 0) + 1;
  }
  const best = Object.entries(found).sort((a, b) => b[1] - a[1])[0];
  return best ? best[0] : '';
}

// ---- 2. dots: one row of 65 places, 3 px apart: 1,1,0,1 (start) + the 60 bits + 1 (end). A dot = 1.
export const DOT_SYNC = [1, 1, 0, 1];
export const DOT_SLOTS = 65;

/** the 65 places of a row: true = a dot */
export function dotSlots(code) {
  const bits = codeToBits(code);
  if (!bits) return [];
  return [...DOT_SYNC, ...bits.split('').map((b) => Number(b)), 1].map(Boolean);
}
