/**
 * The white board beside a Teaching page: paper as wide and shaped like that page, which grows downwards as it is
 * written on. It has its own zoom (Ctrl+wheel or two fingers); wheel, two fingers or dragging (hand tool) move it.
 */
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const MORE = 0.75; // blank room kept below the lowest writing, in pages
export const lowestInk = (lines) =>
  lines.reduce((low, l) => Math.max(low, l.text ? l.y : l.points.reduce((t, p) => Math.max(t, p.y), 0)), 0);

export default function TeachingBoard({ size, zoom, onZoom, gap, lines, tool, style, scroller, onActive, onMenu, children }) {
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
  const height = Math.round(page * Math.max(1, lowestInk(lines) + MORE));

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
    <div ref={scroller} className="tch-board" style={style} onPointerDown={onActive} onContextMenu={onMenu} onMouseDown={onMouseDown} onTouchStart={onTouchStart} onTouchMove={onTouchMove}>
      <div className="tch-paper" style={{ width, height, '--page': `${page}px` }}>
        {children}
      </div>
    </div>
  );
}
