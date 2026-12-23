/**
 * Sums written as in a book (stacked fractions, raised powers, roots with a roof) for the Scientific Calculator.
 *
 * The sum stays one string. A box such as a fraction is an opening mark, its slots with SEP between them, and END:
 *   box('frac', '1', '2')  is  OPEN.frac + '1' + SEP + '2' + END
 * A caret is an index in that string, so every slot has its own places for it.
 * read() gives the pieces to draw, toEngine() what the engine works out, fromPlain() turns typed text into boxes.
 */
import { CalcError, FUNCTIONS } from './engine.js';

// kind: [slots, how the engine reads it]
const KINDS = {
  frac: [2, (a, b) => `((${a})÷(${b}))`],
  mixed: [3, (w, a, b) => `((${w})+(${a})÷(${b}))`],
  pow: [1, (n) => `⌃(${n})`],
  ten: [1, (n) => (/^[-+]?\d+$/.test(n) ? `E${n}` : `×10⌃(${n})`)],
  sqrt: [1, (x) => `sqrt(${x})`],
  cbrt: [1, (x) => `cbrt(${x})`],
  root: [2, (n, x) => `root(${n},${x})`],
  abs: [1, (x) => `abs(${x})`],
  logb: [2, (b, x) => `logb(${b},${x})`],
  integ: [3, (f, a, b) => `integ(${f},${a},${b})`],
  diff: [2, (f, x) => `diff(${f},${x})`],
  sum: [3, (f, a, b) => `sum(${f},${a},${b})`],
  prod: [3, (f, a, b) => `prod(${f},${a},${b})`],
  nCr: [2, (n, r) => `nCr(${n},${r})`],
  nPr: [2, (n, r) => `nPr(${n},${r})`],
  hole: [1, (x) => `(${x})`], // the empty place under a power that has no base yet; settle() puts it there and takes it away
};
const NAMES = Object.keys(KINDS);
const OPEN = Object.fromEntries(NAMES.map((k, i) => [k, String.fromCharCode(0xe000 + i)]));
export const SEP = '\ue0fe';
export const END = '\ue0ff';
const kindOf = (ch) => NAMES[ch.charCodeAt(0) - 0xe000];
/** A box, its missing slots empty. */
export const box = (kind, ...slots) => OPEN[kind] + Array.from({ length: KINDS[kind][0] }, (_, i) => slots[i] || '').join(SEP) + END;

const WORDS = [...FUNCTIONS, 'Ans', 'inf', 'pi'].sort((a, b) => b.length - a.length);

/**
 * The pieces of s: { t: 'ch', text, a, b } or { t: 'box', kind, a, b, slots: [{ a, b, items }] }.
 * a and b are the caret places before and after the piece.
 */
export function read(s) {
  let i = 0;
  const row = () => {
    const from = i;
    const items = [];
    while (i < s.length && s[i] !== SEP && s[i] !== END) {
      const a = i;
      const kind = kindOf(s[i]);
      if (kind) {
        const slots = [];
        do {
          i += 1;
          slots.push(row());
        } while (s[i] === SEP);
        i += 1;
        items.push({ t: 'box', kind, a, b: i, slots });
      } else {
        const word = WORDS.find((w) => s.startsWith(w, i));
        i += word ? word.length + (FUNCTIONS.includes(word) && s[i + word.length] === '(' ? 1 : 0) : 1;
        items.push({ t: 'ch', text: s.slice(a, i), a, b: i });
      }
    }
    return { a: from, b: i, items };
  };
  return row();
}

/** Every place the caret can be, from left to right. */
export function places(s) {
  const out = [];
  const walk = (row) => {
    row.items.forEach((it, i) => {
      // around the empty place under a power there is nothing to stop at
      if (it.kind !== 'hole' && row.items[i - 1]?.kind !== 'hole') out.push(it.a);
      it.slots?.forEach(walk);
    });
    out.push(row.b);
  };
  walk(read(s));
  return out;
}

/** The row the caret is in, with the box and slot number around it. */
export function around(s, p) {
  let found = null;
  const walk = (row, parent, slot) => {
    if (p < row.a || p > row.b) return;
    found = { row, parent, slot };
    row.items.forEach((it) => it.slots?.forEach((x, k) => walk(x, it, k)));
  };
  walk(read(s), null, 0);
  return found;
}

/** The sum in the engine's own way of writing. With loose = true empty slots are let through (for screen readers). */
export function toEngine(s, loose = false) {
  const write = (row, inside) => {
    if (inside && !row.items.length && !loose) throw new CalcError('Fill the empty box');
    let out = '';
    let depth = 0;
    for (const it of row.items) {
      if (it.t === 'box') {
        if (it.kind === 'ten' && !/[\d.]$/.test(out)) out += /[\w)πi!%]$/.test(out) ? '×1' : '1';
        out += KINDS[it.kind][1](...it.slots.map((x) => write(x, true)));
      } else {
        if (it.text.endsWith('(')) depth += 1;
        if (it.text === ')') depth -= 1;
        if (depth < 0) throw new CalcError('There is an extra )');
        out += it.text;
      }
    }
    return out + (inside ? ')'.repeat(depth) : '');
  };
  return write(read(s), false);
}

/** A power always stands on something: with nothing before it, it gets an empty box to fill first. [sum, caret] */
function settle(s, p) {
  const find = (row, test) => {
    for (let i = 0; i < row.items.length; i += 1) {
      const it = row.items[i];
      if (test(it, row.items, i)) return it;
      for (const x of it.slots || []) {
        const inside = find(x, test);
        if (inside) return inside;
      }
    }
    return null;
  };
  // the old empty places go (what was typed into one stays) and come back where they are still needed
  for (let it = find(read(s), (x) => x.kind === 'hole'); it; it = find(read(s), (x) => x.kind === 'hole')) {
    s = s.slice(0, it.a) + s.slice(it.a + 1, it.b - 1) + s.slice(it.b);
    p -= (p > it.a ? 1 : 0) + (p >= it.b ? 1 : 0);
  }
  const bare = (it, items, i) => it.kind === 'pow' && !hasBase(items.slice(0, i), it.a);
  for (let it = find(read(s), bare); it; it = find(read(s), bare)) {
    s = s.slice(0, it.a) + box('hole') + s.slice(it.a);
    p += p === it.a ? 1 : p > it.a ? 2 : 0;
  }
  return [s, p];
}
const hasBase = (before, p) => before.at(-1)?.text === ')' || operandStart(before, p) < p;

const join = (row, s) => s.slice(row.a, row.b);

/** Puts a piece at the caret: [new sum, new caret]. The caret goes to the first empty slot of a box, for a power to its base. */
export function insert(s, p, text) {
  let [from, piece] = [p, text];
  const kind = kindOf(text[0] || ' ');
  if (kind === 'frac' && text === box('frac')) {
    // what stands before it goes on top: 3 then a/b is 3 over an empty box
    const { row } = around(s, p);
    from = operandStart(row.items.filter((it) => it.b <= p), p);
    let top = s.slice(from, p);
    if (top[0] === '(' && top.at(-1) === ')') top = top.slice(1, -1);
    piece = box('frac', top);
  }
  const out = s.slice(0, from) + piece + s.slice(p);
  let at = from + piece.length;
  if (kind) {
    const it = read(piece).items[0];
    const empty = it.slots.find((x) => x.a === x.b);
    if (empty) at = from + empty.a;
    if (kind === 'pow' && !hasBase(around(s, p).row.items.filter((x) => x.b <= p), p)) at = from;
  }
  // typed on a keyboard: "sqrt(" becomes the root itself
  const typed = /(sqrt|cbrt|root|abs|logb|integ|diff|sum|prod|nCr|nPr)\($/.exec(out.slice(0, at));
  if (typed && !kind) {
    const start = at - typed[0].length;
    return insert(out.slice(0, start) + out.slice(at), start, box(typed[1]));
  }
  const [sum, caret] = settle(out, at);
  return [sum, places(sum).find((x) => x >= caret) ?? sum.length];
}

function operandStart(items, p) {
  let k = items.length - 1;
  while (k >= 0 && (['pow', 'ten'].includes(items[k].kind) || /^[!%°′″]$/.test(items[k].text))) k -= 1;
  if (k < 0) return p;
  const it = items[k];
  if (it.t === 'box') return it.a;
  if (/^[\d.]$/.test(it.text)) {
    while (k > 0 && /^[\d.°′″]$/.test(items[k - 1].text || '')) k -= 1;
    return items[k].a;
  }
  if (it.text === ')') {
    for (let depth = 0; k >= 0; k -= 1) {
      const t = items[k].text || '';
      depth += t === ')' ? 1 : t.endsWith('(') ? -1 : 0;
      if (depth === 0) return items[k].a;
    }
    return p;
  }
  return /^(Ans|pi|inf|[πe∞iA-DMxy])$/.test(it.text) ? it.a : p;
}

/** Takes away what is before the caret: [new sum, new caret]. */
export const erase = (s, p) => settle(...cut(s, p));
function cut(s, p) {
  const { row, parent, slot } = around(s, p);
  const before = row.items.find((it) => it.b === p);
  if (before?.t === 'ch') return [s.slice(0, before.a) + s.slice(p), before.a];
  if (before) {
    const full = [...before.slots].reverse().find((x) => x.b > x.a);
    return full ? cut(s, full.b) : [s.slice(0, before.a) + s.slice(p), before.a];
  }
  if (!parent) return [s, p];
  if (parent.kind === 'hole') {
    // no base: the power goes too
    const { items } = around(s, parent.a).row;
    const power = items[items.findIndex((it) => it.a === parent.a) + 1];
    return [s.slice(0, parent.a) + s.slice(power.b), parent.a];
  }
  const rest = parent.slots.slice(slot);
  if (slot > 0 && rest.some((x) => x.b > x.a)) return [s, parent.slots[slot - 1].b];
  // nothing left from here on: the box goes, what was in it stays
  const kept = parent.slots.map((x) => join(x, s)).join('');
  return [s.slice(0, parent.a) + kept + s.slice(parent.b), parent.a + (slot > 0 ? kept.length : 0)];
}

/** One step left (-1) or right (1); past the end it comes in again on the other side. */
export function step(s, p, by) {
  const all = places(s);
  const k = all.indexOf(p) + by;
  return all[(k + all.length) % all.length];
}
/** To the slot above or below (keyboard arrows). */
export function jump(s, p, by) {
  const { parent, slot } = around(s, p);
  return parent?.slots[slot + by]?.b ?? p;
}

/** Text such as 3^2+√(16) or 6.6E-34 with the boxes in place. Boxes already there are kept. */
export function fromPlain(text) {
  const s = text.replace(/\*/g, '×').replace(/²/g, '^2').replace(/³/g, '^3').replace(/⁻¹/g, '^(-1)').replace(/√\(/g, 'sqrt(').replace(/∛\(/g, 'cbrt(');
  const group = (from) => {
    // from is just after "(": the parts between commas and where it ends
    const parts = [];
    let [depth, last, k] = [1, from, from];
    for (; k < s.length; k += 1) {
      if (s[k] === '(') depth += 1;
      if (s[k] === ')') depth -= 1;
      if (depth === 0) break;
      if (s[k] === ',' && depth === 1) {
        parts.push(s.slice(last, k));
        last = k + 1;
      }
    }
    parts.push(s.slice(last, k));
    return [parts.map(fromPlain), k + 1];
  };
  let out = '';
  let i = 0;
  while (i < s.length) {
    const rest = s.slice(i);
    const name = FUNCTIONS.find((f) => rest.startsWith(`${f}(`));
    const simple = /^\^(-?\d+(?:\.\d+)?|[a-zA-Zπ])/.exec(rest);
    const frac = /^(\d+)\/(\d+)(?![\d.])/.exec(rest);
    const ten = /^E([+-]?\d+)/.exec(rest);
    if (name && KINDS[name]) {
      const [parts, end] = group(i + name.length + 1);
      if (parts.length === KINDS[name][0]) {
        out += box(name, ...parts);
        i = end;
        continue;
      }
    }
    if (name) {
      out += `${name}(`;
      i += name.length + 1;
    } else if (rest.startsWith('^(')) {
      const [parts, end] = group(i + 2);
      out += box('pow', parts.join(','));
      i = end;
    } else if (simple) {
      out += box('pow', simple[1]);
      i += simple[0].length;
    } else if (frac && !/[\d.]$/.test(out)) {
      out += box('frac', frac[1], frac[2]);
      i += frac[0].length;
    } else if (ten && /\d$/.test(out)) {
      out += box('ten', ten[1].replace('+', ''));
      i += ten[0].length;
    } else {
      out += rest[0] === '/' ? '÷' : rest[0];
      i += 1;
    }
  }
  return out;
}
