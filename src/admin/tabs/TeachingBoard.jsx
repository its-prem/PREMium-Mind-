/**
 * The board beside a Teaching page: paper in pieces the size and shape of that page, going on to the right and
 * downwards: there is always blank room ahead, and moving to the edge adds more. It has its own zoom (Ctrl+wheel or
 * two fingers); wheel, two fingers or dragging (hand tool) move it.
 */
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const MORE = 0.75; // blank room kept beyond the writing, in pages
const STEP = 0.5; // added when the edge is reached
/** How far to the right and down the writing goes, in pages. */
export const inkReach = (lines) =>
  lines.reduce(
    (far, l) => ({
      right: Math.max(far.right, l.text ? l.x + l.width : l.points.reduce((t, p) => Math.max(t, p.x), 0)),
      low: Math.max(far.low, l.text ? l.y : l.points.reduce((t, p) => Math.max(t, p.y), 0)),
    }),
    { right: 0, low: 0 }
  );

export default function TeachingBoard({ size, page: number, color, zoom, onZoom, gap, lines, tool, style, scroller, onActive, onMenu, children }) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const anchor = useRef(null);
  const pinch = useRef(null);
  const now = useRef(zoom);
  now.current = zoom;

  useEffect(() => {
    const el = scroller.current;
    const ro = new ResizeObserver(() => setBox({ w: el.offsetWidth, h: el.offsetHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fit = size && box.w ? Math.max(0.05, Math.min((box.w - gap) / size.w, (box.h - gap) / size.h)) * zoom : 0;
  const width = fit ? Math.floor(size.w * fit) : 0;
  const page = fit ? Math.floor(size.h * fit) : 0;
  // how far the paper has been moved on this page, beyond what the writing needs
  const [more, setMore] = useState({ page: number, x: 0, y: 0 });
  const extra = more.page === number ? more : { x: 0, y: 0 };
  const reach = inkReach(lines);
  const across = Math.max(extra.x, Math.max(1, reach.right) + MORE);
  const down = Math.max(extra.y, Math.max(1, reach.low) + MORE);
  const onScroll = () => {
    const el = scroller.current;
    if (!width || !page) return;
    const atRight = el.scrollLeft > 0 && el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
    const atBottom = el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 4;
    if (atRight || atBottom) setMore({ page: number, x: atRight ? across + STEP : across, y: atBottom ? down + STEP : down });
  };

  // zoom around the point under the fingers or the pointer
  const zoomAt = useCallback((value, x, y) => {
    const el = scroller.current;
    const r = el.getBoundingClientRect();
    anchor.current = { fx: (el.scrollLeft + x - r.left) / el.scrollWidth, fy: (el.scrollTop + y - r.top) / el.scrollHeight, ax: x - r.left, ay: y - r.top };
    onZoom(value);
  }, [onZoom]);
  useLayoutEffect(() => {
    const el = scroller.current;
    const a = anchor.current;
    if (!a) return;
    anchor.current = null;
    el.scrollLeft = a.fx * el.scrollWidth - a.ax;
    el.scrollTop = a.fy * el.scrollHeight - a.ay;
  }, [width]);

  useEffect(() => {
    const el = scroller.current;
    const onWheel = (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoomAt(now.current * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) / 300), e.clientX, e.clientY);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const onMouseDown = (e) => {
    const el = scroller.current;
    if (!(e.button === 1 || (e.button === 0 && tool === 'move'))) return;
    e.preventDefault();
    const from = { x: e.clientX + el.scrollLeft, y: e.clientY + el.scrollTop };
    const move = (ev) => el.scrollTo(from.x - ev.clientX, from.y - ev.clientY);
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  const two = (t) => ({ d: Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY), x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });
  const onTouchStart = (e) => {
    pinch.current = e.touches.length === 2 ? { ...two(e.touches), zoom } : null;
  };
  const onTouchMove = (e) => {
    const p = pinch.current;
    if (!p || e.touches.length !== 2) return;
    const t = two(e.touches);
    scroller.current.scrollBy(p.x - t.x, p.y - t.y);
    p.x = t.x;
    p.y = t.y;
    const next = (p.zoom * t.d) / p.d;
    if (Math.abs(next - now.current) > 0.08) zoomAt(next, t.x, t.y);
  };

  return (
    <div ref={scroller} className="tch-board" style={style} onScroll={onScroll} onPointerDown={onActive} onContextMenu={onMenu} onMouseDown={onMouseDown} onTouchStart={onTouchStart} onTouchMove={onTouchMove}>
      <div className="tch-paper" style={{ width: Math.round(width * across), height: Math.round(page * down), '--wide': `${width}px`, '--page': `${page}px`, '--sheet': color.bg, '--rule': color.rule }}>
        {children}
      </div>
    </div>
  );
}
