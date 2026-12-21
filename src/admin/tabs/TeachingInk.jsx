/**
 * The writing layer over a Teaching page: pen, eraser (takes away a whole line) and a laser pointer that fades.
 * Lines are kept per page as shares of the page (0..1), so they stay in place when zooming or in full screen.
 * They live only while the file is open.
 */
import React, { useEffect, useRef } from 'react';

const PEN = 0.004; // line width, as a share of the page width
const ERASE_PX = 14;
const TRAIL_MS = 450;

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

// distance of point p from the piece a-b
function near(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

export default function TeachingInk({ book, page, tool, color, version }) {
  const canvas = useRef(null);
  const state = useRef({ line: null, down: new Set(), trail: [], dot: null, frame: 0 });
  const props = useRef({});
  props.current = { book, page, tool, color };

  const draw = () => {
    const el = canvas.current;
    const s = state.current;
    if (!el) return;
    const ctx = el.getContext('2d');
    const { width: w, height: h } = el;
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const line of props.current.book.lines[props.current.page] || []) {
      ctx.strokeStyle = line.color;
      ctx.lineWidth = Math.max(1.5, PEN * w);
      ctx.beginPath();
      line.points.forEach((p, i) => (i ? ctx.lineTo(p.x * w, p.y * h) : ctx.moveTo(p.x * w, p.y * h)));
      if (line.points.length === 1) ctx.lineTo(line.points[0].x * w + 0.1, line.points[0].y * h);
      ctx.stroke();
    }
    // the laser: a fading tail and a glowing dot
    const now = performance.now();
    s.trail = s.trail.filter((p) => now - p.t < TRAIL_MS);
    const r = Math.max(5, 0.007 * w);
    for (let i = 1; i < s.trail.length; i += 1) {
      const a = s.trail[i - 1];
      const b = s.trail[i];
      ctx.strokeStyle = `rgba(255, 20, 20, ${1 - (now - b.t) / TRAIL_MS})`;
      ctx.lineWidth = r;
      ctx.beginPath();
      ctx.moveTo(a.x * w, a.y * h);
      ctx.lineTo(b.x * w, b.y * h);
      ctx.stroke();
    }
    if (s.dot && props.current.tool === 'laser') {
      ctx.fillStyle = '#ff1414';
      ctx.shadowColor = '#ff1414';
      ctx.shadowBlur = r * 2.5;
      ctx.beginPath();
      ctx.arc(s.dot.x * w, s.dot.y * h, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    cancelAnimationFrame(s.frame);
    if (s.trail.length) s.frame = requestAnimationFrame(draw);
  };

  // as sharp as the screen, whatever size the page has now
  useEffect(() => {
    const el = canvas.current;
    const ro = new ResizeObserver(() => {
      const ratio = Math.min(window.devicePixelRatio || 1, 3000 / Math.max(1, el.offsetWidth, el.offsetHeight));
      el.width = Math.max(1, Math.round(el.offsetWidth * ratio));
      el.height = Math.max(1, Math.round(el.offsetHeight * ratio));
      draw();
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(state.current.frame);
    };
  }, []);

  useEffect(() => {
    Object.assign(state.current, { line: null, trail: [], dot: null });
    state.current.down.clear();
    draw();
  }, [book, page, tool, version]);

  const spot = (e) => {
    const r = canvas.current.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };

  const erase = (p) => {
    const { book: b, page: n } = props.current;
    const { offsetWidth: w, offsetHeight: h } = canvas.current;
    const px = (q) => ({ x: q.x * w, y: q.y * h });
    const at = px(p);
    const lines = b.lines[n] || [];
    const left = lines.filter((l) => !l.points.some((q, i) => near(at, px(l.points[i - 1] || q), px(q)) <= ERASE_PX));
    if (left.length === lines.length) return;
    keep(b, n);
    b.lines[n] = left;
  };

  const onPointerDown = (e) => {
    const s = state.current;
    if (e.button !== 0) return;
    s.down.add(e.pointerId);
    // a second finger: it is a pinch, not writing
    if (s.down.size > 1) {
      if (s.line) undoInk(book, page);
      s.line = null;
      draw();
      return;
    }
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const p = spot(e);
    if (tool === 'pen') {
      keep(book, page);
      s.line = { color, points: [p] };
      book.lines[page] = [...(book.lines[page] || []), s.line];
    } else if (tool === 'eraser') erase(p);
    else s.dot = p;
    draw();
  };
  const onPointerMove = (e) => {
    const s = state.current;
    if (s.down.size > 1) return;
    const p = spot(e);
    if (tool === 'laser') {
      s.dot = p;
      s.trail.push({ ...p, t: performance.now() });
    } else if (!s.down.size) return;
    else if (tool === 'pen') s.line?.points.push(p);
    else erase(p);
    draw();
  };
  const onPointerUp = (e) => {
    const s = state.current;
    s.down.delete(e.pointerId);
    s.line = null;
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
