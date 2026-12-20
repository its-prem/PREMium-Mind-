/**
 * Canva-like tools above the resume preview: add a photo, text, box, circle or line; drag it, resize it from its
 * corner, style it, copy it, put it in front / behind; undo and redo. The added things are kept in data.items
 * (see ResumeDocument.jsx for how they are drawn).
 */
import React, { useEffect, useRef, useState } from 'react';
import { DOC_HEIGHT, DOC_WIDTH, ITEM_FONTS } from '../components/ResumeDocument';

const MAX_PHOTOS = 3; // the account keeps at most 200 KB for one resume
const PHOTO_PX = 360;
const SNAP = 8;
const COLORS = ['#18181b', '#ffffff', '#dc2626', '#2563eb', '#059669', '#7c3aed', '#d97706', '#e4e4e7'];

const newId = () => Math.random().toString(36).slice(2, 8);
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const typing = (el) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

/** A picked picture, made small enough to be saved with the resume. */
export function shrink(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, PHOTO_PX / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('not a picture'));
    };
    img.src = url;
  });
}

const patchItem = (setData, id, patch) =>
  setData((prev) => ({ ...prev, items: (prev.items || []).map((it) => (it.id === id ? { ...it, ...patch } : it)) }));

/**
 * Dragging and corner-resizing on the preview. Returns the handlers for the sheet, and wasOnItem(): true when the last
 * press started on an added thing (the click that follows it must not count as a click on the page; with pointer
 * capture the browser reports that click on the sheet, not on the thing).
 */
export function useItemDrag(data, setData, setSelected, onTap) {
  const drag = useRef(null);
  const onItem = useRef(false);
  const stop = () => {
    drag.current = null;
  };

  const handlers = {
    onPointerDown: (e) => {
      const el = e.target.closest('.rs-add');
      onItem.current = !!el;
      if (!el || e.target.isContentEditable) return; // writing in it: let the browser place the cursor
      e.preventDefault();
      document.activeElement?.blur?.(); // so the arrow and Delete keys act on the thing, not on a form field
      const id = el.dataset.item;
      const item = (data.items || []).find((it) => it.id === id);
      if (!item) return;
      const scale = el.closest('.rs-scaled').clientWidth / DOC_WIDTH;
      drag.current = { el, moved: false, id, item, resize: !!e.target.closest('.rs-handle'), width: el.offsetWidth, startX: e.clientX, startY: e.clientY, scale };
      e.currentTarget.setPointerCapture?.(e.pointerId);
      setSelected(id);
    },
    onPointerMove: (e) => {
      const d = drag.current;
      if (!d) return;
      const dx = (e.clientX - d.startX) / d.scale;
      const dy = (e.clientY - d.startY) / d.scale;
      if (!d.moved && Math.abs(e.clientX - d.startX) + Math.abs(e.clientY - d.startY) < 4) return; // a tap, not a drag
      d.moved = true;
      if (d.resize) {
        const patch = { w: clamp(Math.round(d.item.w + dx), 20, DOC_WIDTH) };
        if (d.item.type === 'rect') patch.h = clamp(Math.round(d.item.h + dy), 10, DOC_HEIGHT);
        patchItem(setData, d.id, patch);
        return;
      }
      let x = clamp(Math.round(d.item.x + dx), 0, DOC_WIDTH - 20);
      const middle = Math.round((DOC_WIDTH - d.width) / 2);
      if (Math.abs(x - middle) < SNAP) x = middle; // sticks to the middle of the page
      patchItem(setData, d.id, { x, y: clamp(Math.round(d.item.y + dy), 0, DOC_HEIGHT - 10) });
    },
    onPointerUp: () => {
      const d = drag.current;
      stop();
      if (d && !d.moved && !d.resize) onTap(d.el); // a tap (handled here: the tool bar may cover the spot by now)
    },
    onPointerCancel: stop,
  };
  return { handlers, wasOnItem: () => onItem.current };
}

/** Undo / redo of the whole resume. A step is recorded when the student pauses for a moment. */
export function useHistory(data, restore) {
  const past = useRef([]);
  const future = useRef([]);
  const current = useRef(data);
  const [, refresh] = useState(0);

  const record = () => {
    if (current.current === data) return;
    past.current = [...past.current.slice(-39), current.current];
    future.current = [];
    current.current = data;
    refresh((n) => n + 1);
  };

  useEffect(() => {
    const timer = setTimeout(record, 500);
    return () => clearTimeout(timer);
  }, [data]); // eslint-disable-line

  const step = (from, to) => {
    if (!from.current.length) return;
    to.current.push(current.current);
    current.current = from.current.pop();
    restore(current.current);
    refresh((n) => n + 1);
  };

  return {
    canUndo: past.current.length > 0 || current.current !== data,
    canRedo: future.current.length > 0,
    undo: () => {
      record(); // a change made a moment ago counts too
      step(past, future);
    },
    redo: () => step(future, past),
  };
}

export default function ResumeTools({ data, setData, selected, setSelected, history }) {
  const [error, setError] = useState('');
  const input = useRef(null);
  const items = data.items || [];
  const item = items.find((it) => it.id === selected);
  const photosFull = items.filter((it) => it.type === 'image').length >= MAX_PHOTOS;

  const add = (next) => {
    const id = newId();
    setData((prev) => ({ ...prev, items: [...(prev.items || []), { ...next, id }] }));
    setSelected(id);
  };
  const change = (patch) => patchItem(setData, selected, patch);
  const remove = () => {
    setData((prev) => ({ ...prev, items: (prev.items || []).filter((it) => it.id !== selected) }));
    setSelected('');
  };
  const copy = () => add({ ...item, x: item.x + 16, y: item.y + 16 });
  // later in the list = on top
  const layer = (front) =>
    setData((prev) => {
      const rest = (prev.items || []).filter((it) => it.id !== selected);
      return { ...prev, items: front ? [...rest, item] : [item, ...rest] };
    });

  useEffect(() => {
    const onKey = (e) => {
      if (typing(e.target)) return;
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && (key === 'z' || key === 'y')) {
        e.preventDefault();
        if (key === 'y' || e.shiftKey) history.redo();
        else history.undo();
        return;
      }
      if (!item) return;
      const move = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
      if (move) {
        e.preventDefault();
        const by = e.shiftKey ? 10 : 1;
        change({ x: item.x + move[0] * by, y: item.y + move[1] * by });
      } else if (key === 'delete' || key === 'backspace') {
        e.preventDefault();
        remove();
      } else if (key === 'escape') {
        setSelected('');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      const src = await shrink(file);
      add({ type: 'image', src, shape: 'square', x: DOC_WIDTH - 170, y: 36, w: 130 });
    } catch {
      setError('Ye photo nahi khuli. JPG ya PNG chunein.');
    }
  };

  const middleY = Math.round(DOC_HEIGHT / 2);
  const tool = (icon, label, onClick, props) => (
    <button type="button" className="re-btn" onClick={onClick} {...props}>
      <ion-icon name={icon}></ion-icon> {label}
    </button>
  );

  return (
    <div className="re-tools">
      <div className="re-tools-row">
        {tool('image-outline', 'Photo', () => input.current.click(), { disabled: photosFull })}
        {tool('text-outline', 'Text', () => add({ type: 'text', text: 'Your text', x: 60, y: DOC_HEIGHT - 120, w: 300, size: 14, color: '#18181b' }))}
        {tool('square-outline', 'Box', () => add({ type: 'rect', x: 297, y: middleY, w: 200, h: 80, color: '#e4e4e7' }))}
        {tool('ellipse-outline', 'Circle', () => add({ type: 'circle', x: 347, y: middleY, w: 100, color: '#2563eb' }))}
        {tool('remove-outline', 'Line', () => add({ type: 'line', x: 197, y: middleY, w: 400, size: 3, color: '#18181b' }))}
        {tool('arrow-undo-outline', 'Undo', history.undo, { disabled: !history.canUndo })}
        {tool('arrow-redo-outline', 'Redo', history.redo, { disabled: !history.canRedo })}
        <input ref={input} type="file" accept="image/*" hidden onChange={pick} />
      </div>
      <p className="re-tools-hint">{error || 'Kisi bhi text par click karke wahin likho. Cheez ko pakad kar khiskao, neeche wale neele gole se chhota-bada karo.'}</p>

      {item && (
        <div className="re-tools-row re-tools-item">
          {item.type === 'text' && (
            <>
              <select className="re-tools-select" value={item.font || 'sans'} onChange={(e) => change({ font: e.target.value })} aria-label="Font">
                {Object.entries(ITEM_FONTS).map(([key, f]) => (
                  <option key={key} value={key}>
                    {f.label}
                  </option>
                ))}
              </select>
              <button type="button" className={`re-btn${item.bold ? ' re-btn-dark' : ''}`} aria-pressed={!!item.bold} onClick={() => change({ bold: !item.bold })}>
                <b>B</b>
              </button>
              <button type="button" className={`re-btn${item.italic ? ' re-btn-dark' : ''}`} aria-pressed={!!item.italic} onClick={() => change({ italic: !item.italic })}>
                <i>I</i>
              </button>
              {['left', 'center', 'right'].map((a) => (
                <button key={a} type="button" className={`re-btn${(item.align || 'left') === a ? ' re-btn-dark' : ''}`} onClick={() => change({ align: a })}>
                  {a[0].toUpperCase() + a.slice(1)}
                </button>
              ))}
            </>
          )}
          {item.type !== 'image' && (
            <div className="re-tools-colors">
              {COLORS.map((c) => (
                <button key={c} type="button" className={`re-swatch${item.color === c ? ' is-on' : ''}`} style={{ background: c }} aria-label={`Color ${c}`} onClick={() => change({ color: c })} />
              ))}
              <input type="color" value={item.color || '#18181b'} onChange={(e) => change({ color: e.target.value })} aria-label="Any color" />
            </div>
          )}
          {(item.type === 'text' || item.type === 'line') && (
            <label className="re-tools-size">
              {item.type === 'text' ? 'Size' : 'Thickness'}
              <input type="range" min={item.type === 'text' ? 9 : 1} max={item.type === 'text' ? 56 : 20} value={item.size} onChange={(e) => change({ size: Number(e.target.value) })} />
            </label>
          )}
          {item.type === 'image' && tool('ellipse-outline', item.shape === 'round' ? 'Square' : 'Round', () => change({ shape: item.shape === 'round' ? 'square' : 'round' }))}
          {tool('copy-outline', 'Copy', copy, { disabled: item.type === 'image' && photosFull })}
          {tool('arrow-up-outline', 'Front', () => layer(true))}
          {tool('arrow-down-outline', 'Back', () => layer(false))}
          {tool('trash-outline', 'Delete', remove)}
          <button type="button" className="re-btn re-btn-dark" onClick={() => setSelected('')}>
            Done
          </button>
        </div>
      )}
    </div>
  );
}
