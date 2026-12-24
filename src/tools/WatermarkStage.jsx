import React, { useEffect, useRef, useState } from 'react';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const MAX_ZOOM = 6;

/**
 * The page with the watermark on it, worked with the fingers:
 *   - on the watermark: one finger moves it, two fingers resize and turn it (the round corner does both with one finger);
 *   - on the page: two fingers (or a double tap, or Ctrl + wheel) zoom, one finger moves the zoomed page.
 * page: { canvas, w, h }   paint(ctx, page): draws the watermark
 * mark: { x, y, w, h, angle } in page pixels (its centre, size and turn), or null when it cannot be held (repeated / no photo)
 * onMark({ x, y, scale, turn }): the new centre, how much bigger than at the start of the gesture, and the new angle
 * onHold(): a gesture on the watermark starts
 */
export default function WatermarkStage({ page, paint, mark, onMark, onHold, busyText }) {
  const root = useRef(null);
  const canvas = useRef(null);
  const [view, setView] = useState({ z: 1, x: 0, y: 0 });
  const [wide, setWide] = useState(0); // width of the page on the screen at 100%
  const fingers = useRef(new Map());
  const act = useRef(null);
  const lastTap = useRef(null);
  const now = useRef({});
  now.current = { view, mark, wide, page };

  useEffect(() => {
    const el = root.current;
    const fit = () => {
      if (!page) return;
      const maxTall = Math.max(260, window.innerHeight * 0.6);
      setWide(Math.min(el.clientWidth, (maxTall * page.w) / page.h));
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, [page]);
  useEffect(() => setView({ z: 1, x: 0, y: 0 }), [page]);

  useEffect(() => {
    const c = canvas.current;
    if (!c || !page) return;
    if (c.width !== page.canvas.width || c.height !== page.canvas.height) {
      c.width = page.canvas.width;
      c.height = page.canvas.height;
    }
    const ctx = c.getContext('2d');
    ctx.drawImage(page.canvas, 0, 0);
    paint(ctx, c.width, c.height);
  });

  const tall = page ? (wide * page.h) / page.w : 0;
  const k = page && wide ? wide / page.canvas.width : 1; // screen pixels for one page pixel at 100%

  // the page never leaves its frame
  const settle = (v) => {
    const { wide: w, page: p } = now.current;
    const h = (w * p.h) / p.w;
    const z = clamp(v.z, 1, MAX_ZOOM);
    return { z, x: clamp(v.x, w - w * z, 0), y: clamp(v.y, h - h * z, 0) };
  };
  const spot = (e) => {
    const r = root.current.querySelector('.tl-stage-page').getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const zoomAt = (z, at) =>
    setView((v) => {
      const next = clamp(z, 1, MAX_ZOOM);
      return settle({ z: next, x: at.x - ((at.x - v.x) * next) / v.z, y: at.y - ((at.y - v.y) * next) / v.z });
    });
  const middle = () => ({ x: wide / 2, y: tall / 2 });

  /** Starts (or restarts, when a finger is added or lifted) what the fingers are doing. */
  const begin = (kind) => {
    const list = [...fingers.current.values()];
    if (!list.length) {
      act.current = null;
      return;
    }
    const { view: v, mark: m } = now.current;
    const start = { kind, a: list[0], v, m: m && { ...m } };
    if (list.length > 1) {
      start.b = list[1];
      start.span = Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y);
      start.dir = Math.atan2(list[1].y - list[0].y, list[1].x - list[0].x);
      start.mid = { x: (list[0].x + list[1].x) / 2, y: (list[0].y + list[1].y) / 2 };
    }
    act.current = start;
    if (kind !== 'page') onHold();
  };

  const onDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (fingers.current.size > 1) return;
    const kind = act.current?.kind || (e.target.closest('.tl-stage-turn') ? 'turn' : e.target.closest('.tl-stage-mark') ? 'mark' : 'page');
    if (e.pointerType === 'mouse') e.preventDefault();
    const at = spot(e);
    // double tap on the page: in and out
    if (kind === 'page' && !fingers.current.size) {
      const t = lastTap.current;
      if (t && e.timeStamp - t.t < 320 && Math.hypot(at.x - t.x, at.y - t.y) < 30) {
        lastTap.current = null;
        zoomAt(now.current.view.z > 1.05 ? 1 : 2.5, at);
        return;
      }
      lastTap.current = { ...at, t: e.timeStamp };
    }
    root.current.setPointerCapture?.(e.pointerId);
    fingers.current.set(e.pointerId, at);
    begin(kind === 'turn' && fingers.current.size > 1 ? 'mark' : kind);
  };

  const onMove = (e) => {
    const s = act.current;
    if (!s || !fingers.current.has(e.pointerId)) return;
    fingers.current.set(e.pointerId, spot(e));
    const [a, b] = [...fingers.current.values()];
    if (s.kind === 'page') {
      if (b) {
        const span = Math.hypot(a.x - b.x, a.y - b.y);
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const z = clamp((s.v.z * span) / Math.max(1, s.span), 1, MAX_ZOOM);
        setView(settle({ z, x: mid.x - ((s.mid.x - s.v.x) * z) / s.v.z, y: mid.y - ((s.mid.y - s.v.y) * z) / s.v.z }));
      } else if (s.v.z > 1) {
        setView(settle({ z: s.v.z, x: s.v.x + a.x - s.a.x, y: s.v.y + a.y - s.a.y }));
      }
      return;
    }
    if (!s.m) return;
    const px = k * s.v.z;
    if (s.kind === 'turn') {
      const cx = s.v.x + s.m.x * px;
      const cy = s.v.y + s.m.y * px;
      const r0 = Math.hypot(s.a.x - cx, s.a.y - cy);
      const turned = Math.atan2(a.y - cy, a.x - cx) - Math.atan2(s.a.y - cy, s.a.x - cx);
      onMark({ x: s.m.x, y: s.m.y, scale: Math.hypot(a.x - cx, a.y - cy) / Math.max(1, r0), turn: s.m.angle - (turned * 180) / Math.PI });
    } else if (b) {
      const span = Math.hypot(a.x - b.x, a.y - b.y);
      const turned = Math.atan2(b.y - a.y, b.x - a.x) - s.dir;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      onMark({
        x: s.m.x + (mid.x - s.mid.x) / px,
        y: s.m.y + (mid.y - s.mid.y) / px,
        scale: span / Math.max(1, s.span),
        turn: s.m.angle - (turned * 180) / Math.PI,
      });
    } else {
      onMark({ x: s.m.x + (a.x - s.a.x) / px, y: s.m.y + (a.y - s.a.y) / px, scale: 1, turn: s.m.angle });
    }
  };

  const onUp = (e) => {
    if (!fingers.current.delete(e.pointerId)) return;
    begin(act.current?.kind === 'turn' ? 'mark' : act.current?.kind);
  };

  // Ctrl + wheel (and the pinch of a laptop's touchpad)
  useEffect(() => {
    const el = root.current;
    const wheel = (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      zoomAt(now.current.view.z * Math.exp(-e.deltaY / 200), spot(e));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []); // eslint-disable-line

  const box = mark && {
    left: mark.x * k,
    top: mark.y * k,
    width: Math.max(mark.w * k, 26 / view.z),
    height: Math.max(mark.h * k, 26 / view.z),
    transform: `translate(-50%, -50%) rotate(${-mark.angle}deg)`,
    '--one': `${1 / view.z}px`,
  };

  return (
    <div
      className={`tl-stage ${view.z > 1 ? 'is-zoomed' : ''}`}
      ref={root}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <div className="tl-stage-page" style={{ width: wide || undefined, height: tall || 220 }}>
        <div className="tl-stage-in" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})` }}>
          <canvas ref={canvas} />
          {box && page && (
            <div className="tl-stage-mark" style={box}>
              <span className="tl-stage-turn"><ion-icon name="refresh-outline"></ion-icon></span>
            </div>
          )}
        </div>
        {!page && <p className="tl-stage-wait">{busyText}</p>}
      </div>
      {page && (
        <div className="tl-stage-zoom" onPointerDown={(e) => e.stopPropagation()}>
          <button type="button" aria-label="Zoom out" disabled={view.z <= 1} onClick={() => zoomAt(view.z / 1.5, middle())}><ion-icon name="remove-outline"></ion-icon></button>
          <button type="button" aria-label="Show the whole page" onClick={() => setView({ z: 1, x: 0, y: 0 })}>{Math.round(view.z * 100)}%</button>
          <button type="button" aria-label="Zoom in" disabled={view.z >= MAX_ZOOM} onClick={() => zoomAt(view.z * 1.5, middle())}><ion-icon name="add-outline"></ion-icon></button>
        </div>
      )}
    </div>
  );
}
