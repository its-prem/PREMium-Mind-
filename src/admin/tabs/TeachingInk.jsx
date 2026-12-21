/**
 * The writing layer over a Teaching page: pen, eraser (takes away a whole line) and a laser pointer: what it draws
 * glows while the button or finger is down and fades away after it is lifted.
 * Lines are kept per page as shares of the page (0..1), so they stay in place when zooming or in full screen.
 * On the white board (`ratio` = height / width of a page) y counts in board pages and goes on past 1.
 * The canvas covers only the part of the paper that is on screen, so it stays sharp at any zoom and length.
 * The pen's lines are tidied when the pen is lifted (straight lines made straight, the shake evened out).
 * "write" reads the handwriting a moment after the pen is lifted and writes it again in a handwriting font. All such
 * text on a page has the size of the first one, sits on evenly spaced rows and starts on the same left edge.
 * They live only while the file is open.
 */
import React, { useEffect, useRef } from 'react';
import { readHandwriting } from '../../lib/handwriting';

const PEN = 0.004; // line width, as a share of the page width
const ERASE_PX = 14;
const READ_AFTER_MS = 900; // a pause this long means the word / line is finished
// Kalam looks hand written and has both English and Hindi letters
const FONT = (px) => `400 ${px}px Kalam, Caveat, cursive`;
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Kalam&display=swap';
let fontSheet = null;
/** Downloads the handwriting font (only when this page is used); `text` picks the letters needed. */
function loadFont(text) {
  fontSheet ||= new Promise((done) => {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: FONT_CSS });
    link.onload = done;
    link.onerror = () => {
      link.remove();
      fontSheet = null;
      done();
    };
    document.head.appendChild(link);
  });
  const ready = fontSheet.then(() => document.fonts.load(FONT(40), text || 'a')).catch(() => {});
  return Promise.race([ready, new Promise((done) => setTimeout(done, 4000))]); // never hold the text back for long
}
const FADE_MS = 900; // the laser line disappears this long after it is lifted
const HOLD_MS = 350; // ... after staying bright for a moment

// a smooth curve through the middle points; each piece may have its own width
function curve(ctx, pts, w, h, width) {
  const at = (p) => [p.x * w, p.y * h];
  const mid = (a, b) => [((a.x + b.x) / 2) * w, ((a.y + b.y) / 2) * h];
  if (pts.length < 3) {
    ctx.lineWidth = width(pts[0]);
    ctx.beginPath();
    ctx.moveTo(...at(pts[0]));
    const last = at(pts[pts.length - 1]);
    ctx.lineTo(last[0] + 0.1, last[1]);
    ctx.stroke();
    return;
  }
  for (let i = 1; i < pts.length - 1; i += 1) {
    ctx.lineWidth = width(pts[i]);
    ctx.beginPath();
    ctx.moveTo(...(i === 1 ? at(pts[0]) : mid(pts[i - 1], pts[i])));
    ctx.quadraticCurveTo(...at(pts[i]), ...(i === pts.length - 2 ? at(pts[i + 1]) : mid(pts[i], pts[i + 1])));
    ctx.stroke();
  }
}

/** book = { lines: {page: [line]}, past: {page: [earlier lists]} } */
export const newInk = () => ({ lines: {}, past: {} });
const keep = (book, page) => (book.past[page] ||= []).push(book.lines[page] || []);
export function undoInk(book, page) {
  const before = book.past[page]?.pop();
  if (before) book.lines[page] = before;
}
export function clearInk(book, page) {
  if (!book.lines[page]?.length) return;
  keep(book, page);
  book.lines[page] = [];
}

// Evens out a finished pen line (points in screen pixels): a nearly straight one becomes straight, others lose
// the small shakes while their sharp corners stay.
function tidy(pts) {
  if (pts.length < 3) return pts;
  const a = pts[0];
  const b = pts[pts.length - 1];
  const long = Math.hypot(b.x - a.x, b.y - a.y);
  if (long > 60 && pts.every((p) => near(p, a, b) < Math.max(4, long * 0.035))) {
    const end = { ...b };
    if (Math.abs(b.y - a.y) < long * 0.07) end.y = a.y; // almost level: level
    else if (Math.abs(b.x - a.x) < long * 0.07) end.x = a.x; // almost upright: upright
    return [a, end];
  }
  // points at equal distances
  const even = [a];
  for (let i = 1; i < pts.length; i += 1) {
    let last = even[even.length - 1];
    let d = Math.hypot(pts[i].x - last.x, pts[i].y - last.y);
    while (d >= 3) {
      const t = 3 / d;
      last = { ...pts[i], x: last.x + (pts[i].x - last.x) * t, y: last.y + (pts[i].y - last.y) * t };
      even.push(last);
      d -= 3;
    }
  }
  even.push(b);
  const corner = (i, list) => {
    const p = list[Math.max(0, i - 3)];
    const q = list[i];
    const r = list[Math.min(list.length - 1, i + 3)];
    const turn = Math.abs(Math.atan2(r.y - q.y, r.x - q.x) - Math.atan2(q.y - p.y, q.x - p.x));
    return Math.min(turn, 2 * Math.PI - turn) > 1.1;
  };
  const sharp = even.map((_, i) => corner(i, even));
  let out = even;
  for (let pass = 0; pass < 3; pass += 1) {
    out = out.map((p, i) =>
      i === 0 || i === out.length - 1 || sharp[i]
        ? p
        : { ...p, x: (out[i - 1].x + 2 * p.x + out[i + 1].x) / 4, y: (out[i - 1].y + 2 * p.y + out[i + 1].y) / 4 }
    );
  }
  return out;
}

// distance of point p from the piece a-b
function near(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

/** Draws pen lines and texts on a page that is w by h pixels. `shades` swaps pen colours (on a dark board). */
export function paintInk(ctx, lines, w, h, shades) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const line of lines) {
    if (line.text) {
      ctx.font = FONT(line.size * w);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = shades?.[line.color] || line.color;
      ctx.fillText(line.text, line.x * w, line.y * h);
    } else {
      ctx.strokeStyle = shades?.[line.color] || line.color;
      curve(ctx, line.points, w, h, (p) => Math.max(1, PEN * w * (p.k || 1)));
    }
  }
}
/** Waits for the handwriting font, when some of the lines are text. */
export const inkFont = (lines) => (lines.some((l) => l.text) ? loadFont(lines.map((l) => l.text || '').join('')) : Promise.resolve());

export default function TeachingInk({ book, page, tool, color, version, lang, onProblem, onChange, ratio, shades }) {
  const canvas = useRef(null);
  const state = useRef({ view: { left: 0, top: 0 }, line: null, down: new Set(), beams: [], beam: null, dot: null, last: null, frame: 0, pending: null, timer: 0 });
  const props = useRef({});
  props.current = { book, page, tool, color, lang, onProblem, onChange, ratio, shades };

  // the size of one page on screen, in CSS pixels
  const units = () => {
    const sheet = canvas.current.parentElement;
    const w = sheet.offsetWidth || 1;
    return { w, h: props.current.ratio ? w * props.current.ratio : sheet.offsetHeight || 1 };
  };

  const draw = () => {
    const el = canvas.current;
    const s = state.current;
    if (!el) return;
    const ctx = el.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, el.width, el.height);
    const sharp = el.width / (el.offsetWidth || 1);
    ctx.setTransform(sharp, 0, 0, sharp, -s.view.left * sharp, -s.view.top * sharp);
    const { w, h } = units();
    const waiting = s.pending && s.pending.book === props.current.book && s.pending.page === props.current.page ? s.pending.lines : [];
    paintInk(ctx, [...(props.current.book.lines[props.current.page] || []), ...waiting], w, h, props.current.shades);
    // the laser: a red glow with a white heart
    const now = performance.now();
    s.beams = s.beams.filter((b) => !b.end || now - b.end < HOLD_MS + FADE_MS);
    const r = Math.max(4, 0.0055 * w);
    for (const beam of s.beams) {
      ctx.globalAlpha = beam.end ? Math.min(1, 1 - (now - beam.end - HOLD_MS) / FADE_MS) : 1;
      ctx.shadowColor = '#ff0a2f';
      ctx.shadowBlur = r * 3 * sharp;
      ctx.strokeStyle = '#ff1f3d';
      curve(ctx, beam.points, w, h, () => r * 1.7);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#fff1f3';
      curve(ctx, beam.points, w, h, () => r * 0.6);
    }
    ctx.globalAlpha = 1;
    if (s.dot && props.current.tool === 'laser') {
      const [x, y] = [s.dot.x * w, s.dot.y * h];
      const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
      glow.addColorStop(0, '#ffffff');
      glow.addColorStop(0.22, '#ffd5da');
      glow.addColorStop(0.36, '#ff1f3d');
      glow.addColorStop(1, 'rgba(255, 10, 47, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, r * 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    cancelAnimationFrame(s.frame);
    if (s.beams.some((b) => b.end)) s.frame = requestAnimationFrame(draw);
  };

  // the canvas is laid over the visible part of the paper, with at least two pixels to each screen point
  useEffect(() => {
    const el = canvas.current;
    const sheet = el.parentElement;
    const view = sheet.parentElement; // the part that scrolls
    const place = () => {
      const a = sheet.getBoundingClientRect();
      const b = view.getBoundingClientRect();
      const left = Math.max(0, Math.floor(b.left - a.left));
      const top = Math.max(0, Math.floor(b.top - a.top));
      const width = Math.max(1, Math.ceil(Math.min(a.width, b.right - a.left)) - left);
      const height = Math.max(1, Math.ceil(Math.min(a.height, b.bottom - a.top)) - top);
      state.current.view = { left, top };
      Object.assign(el.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
      const sharp = Math.min(Math.max(window.devicePixelRatio || 1, 2), Math.sqrt(9e6 / (width * height)));
      const px = Math.round(width * sharp);
      const py = Math.round(height * sharp);
      if (el.width !== px || el.height !== py) Object.assign(el, { width: px, height: py });
      draw();
    };
    const ro = new ResizeObserver(place);
    ro.observe(sheet);
    ro.observe(view);
    view.addEventListener('scroll', place, { passive: true });
    return () => {
      ro.disconnect();
      view.removeEventListener('scroll', place);
      cancelAnimationFrame(state.current.frame);
    };
  }, []);

  useEffect(() => {
    read(); // what was being written belongs to the page and tool it was written with
    Object.assign(state.current, { line: null, beams: [], beam: null, dot: null });
    state.current.down.clear();
    draw();
  }, [book, page, tool, version]);
  useEffect(() => draw(), [shades]);

  // the handwriting is finished: read it and put typed text where it was written
  const read = async () => {
    const s = state.current;
    clearTimeout(s.timer);
    const job = s.pending;
    const el = canvas.current;
    if (!job?.lines.length || !el) return;
    s.pending = null;
    s.line = null;
    const { w, h } = units();
    const all = job.lines.flatMap((l) => l.points).map((p) => ({ x: p.x * w, y: p.y * h }));
    const left = Math.min(...all.map((p) => p.x));
    const top = Math.min(...all.map((p) => p.y));
    const wide = Math.max(...all.map((p) => p.x)) - left;
    const tall = Math.max(...all.map((p) => p.y)) - top;
    const strokes = job.lines.map((l) => ({
      x: l.points.map((p) => Math.round(p.x * w - left)),
      y: l.points.map((p) => Math.round(p.y * h - top)),
      t: l.points.map((p) => Math.round(p.t - job.start)),
    }));
    let text = '';
    try {
      text = await readHandwriting(strokes, job.lang, Math.max(w, wide), Math.max(h, tall));
    } catch {
      /* no internet, or the service did not answer */
    }
    if (text) await loadFont(text);
    keep(job.book, job.page);
    const lines = job.book.lines[job.page] || [];
    if (text) {
      const ctx = el.getContext('2d');
      ctx.font = FONT(100);
      const m = ctx.measureText(text);
      const texts = lines.filter((l) => l.text);
      const first = texts[0];
      // the first text decides the size (a dash or a dot has almost no height: it must not become huge)
      const ink = Math.max(45, m.actualBoundingBoxAscent + m.actualBoundingBoxDescent);
      const size = first ? first.size * w : Math.max(14, (tall * 100) / ink);
      const width = (m.width * size) / 100;
      let x = left;
      let y = top + tall / 2 + size * 0.3; // the line the letters stand on
      if (first) {
        // rows at equal distances from the first one, and the same left edge
        const gap = size * 1.45;
        y = first.y * h + Math.round((y - first.y * h) / gap) * gap;
        if (Math.abs(x - first.x * w) < Math.max(40, size * 2)) x = first.x * w;
        // never on top of a text already in that row
        const row = texts.filter((t) => Math.abs(t.y * h - y) < gap / 2).sort((p, q) => p.x - q.x);
        for (const t of row) {
          const from = t.x * w;
          const to = from + t.width * w;
          if (x < to && x + width > from) x = to + size * 0.3;
        }
      }
      job.book.lines[job.page] = [...lines, { text, color: job.color, x: x / w, y: y / h, size: size / w, width: width / w }];
      props.current.onProblem('');
    } else {
      job.book.lines[job.page] = [...lines, ...job.lines]; // the handwriting itself stays
      props.current.onProblem('Could not read the handwriting. Check the internet and write clearly.');
    }
    props.current.onChange?.(job.book);
    draw();
  };

  useEffect(() => () => clearTimeout(state.current.timer), []);
  useEffect(() => {
    if (tool === 'write') loadFont();
  }, [tool]);

  const spot = (e) => {
    const r = canvas.current.parentElement.getBoundingClientRect();
    const { w, h } = units();
    return { x: (e.clientX - r.left) / w, y: (e.clientY - r.top) / h };
  };

  const erase = (p) => {
    const { book: b, page: n } = props.current;
    const { w, h } = units();
    const px = (q) => ({ x: q.x * w, y: q.y * h });
    const at = px(p);
    const lines = b.lines[n] || [];
    const hit = (l) => {
      if (!l.text) return l.points.some((q, i) => near(at, px(l.points[i - 1] || q), px(q)) <= ERASE_PX);
      const size = l.size * w;
      return at.x >= l.x * w - 4 && at.x <= (l.x + l.width) * w + 4 && at.y >= l.y * h - size && at.y <= l.y * h + size * 0.35;
    };
    const left = lines.filter((l) => !hit(l));
    if (left.length === lines.length) return;
    keep(b, n);
    b.lines[n] = left;
    props.current.onChange?.(b);
  };

  // a new point of a line: the shake of the hand is evened out, and the pen is thinner when it moves fast
  const add = (line, e) => {
    const s = state.current;
    const raw = spot(e);
    const prev = line.points[line.points.length - 1];
    const x = prev.x + (raw.x - prev.x) * 0.6;
    const y = prev.y + (raw.y - prev.y) * 0.6;
    const moved = Math.hypot((x - prev.x) * units().w, (y - prev.y) * units().h);
    if (moved < 0.7) return;
    const speed = moved / Math.max(1, e.timeStamp - s.last);
    s.last = e.timeStamp;
    const wanted = e.pointerType === 'pen' && e.pressure ? 0.45 + e.pressure * 1.1 : Math.max(0.65, 1.3 - speed * 0.28);
    line.points.push({ x, y, t: e.timeStamp, k: (prev.k || 1) * 0.7 + wanted * 0.3 });
  };
  // the browser may hand over several positions at once: all of them make the curve rounder
  const all = (e) => {
    const list = e.nativeEvent.getCoalescedEvents?.();
    return list?.length ? list : [e.nativeEvent];
  };

  const onPointerDown = (e) => {
    const s = state.current;
    if (e.button !== 0) return;
    s.down.add(e.pointerId);
    // a second finger: it is a pinch, not writing
    if (s.down.size > 1) {
      if (s.line && s.pending) s.pending.lines = s.pending.lines.filter((l) => l !== s.line);
      else if (s.line) undoInk(book, page);
      s.line = null;
      s.beams = s.beams.filter((b) => b !== s.beam);
      draw();
      return;
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* the pointer is already gone */
    }
    const p = { ...spot(e), t: e.timeStamp };
    s.last = e.timeStamp;
    if (tool === 'write') {
      clearTimeout(s.timer);
      s.pending ||= { book, page, color, lang, start: e.timeStamp, lines: [] };
      s.line = { color, points: [p] };
      s.pending.lines.push(s.line);
    } else if (tool === 'pen') {
      keep(book, page);
      s.line = { color, points: [p] };
      book.lines[page] = [...(book.lines[page] || []), s.line];
    } else if (tool === 'eraser') erase(p);
    else {
      s.dot = p;
      s.beam = { points: [p], end: 0 };
      s.beams.push(s.beam);
    }
    draw();
  };
  const onPointerMove = (e) => {
    const s = state.current;
    if (s.down.size > 1) return;
    if (tool === 'laser') {
      s.dot = spot(e);
      if (s.down.size && s.beam) all(e).forEach((ev) => add(s.beam, ev));
    } else if (!s.down.size) return;
    else if (tool === 'pen' || tool === 'write') {
      if (s.line) all(e).forEach((ev) => add(s.line, ev));
    } else erase(spot(e));
    draw();
  };
  const onPointerUp = (e) => {
    const s = state.current;
    s.down.delete(e.pointerId);
    if (tool === 'pen' && s.line) {
      const { w, h } = units();
      s.line.points = tidy(s.line.points.map((p) => ({ ...p, x: p.x * w, y: p.y * h }))).map((p) => ({ ...p, x: p.x / w, y: p.y / h }));
      props.current.onChange?.(book);
    }
    s.line = null;
    if (s.pending) {
      clearTimeout(s.timer);
      s.timer = setTimeout(read, READ_AFTER_MS);
    }
    if (s.beam) s.beam.end = performance.now();
    s.beam = null;
    if (e.pointerType !== 'mouse') s.dot = null;
    draw();
  };

  return (
    <canvas
      ref={canvas}
      className={`tch-ink is-${tool}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') {
          state.current.dot = null;
          draw();
        }
      }}
    />
  );
}
