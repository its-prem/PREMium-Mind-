/**
 * The small toolbar above the resume preview: add a photo or a text, move it by dragging it on the page,
 * change its size, remove it. The added things are kept in data.items (see ResumeDocument.jsx for how they are drawn).
 */
import React, { useRef, useState } from 'react';
import { DOC_HEIGHT, DOC_WIDTH } from '../components/ResumeDocument';

const MAX_PHOTOS = 3; // the account keeps at most 200 KB for one resume
const PHOTO_PX = 360;

const newId = () => Math.random().toString(36).slice(2, 8);
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

/** A picked picture, made small enough to be saved with the resume. */
function shrink(file) {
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

/**
 * Dragging an added thing on the preview. Returns the handlers for the sheet, and wasOnItem(): true when the last press
 * started on an added thing (the click that follows it must not count as a click on the page; with pointer capture
 * the browser reports that click on the sheet, not on the thing).
 */
export function useItemDrag(setData, setSelected) {
  const drag = useRef(null);
  const onItem = useRef(false);
  const move = (id, x, y) => setData((prev) => ({ ...prev, items: (prev.items || []).map((it) => (it.id === id ? { ...it, x, y } : it)) }));

  const handlers = {
    onPointerDown: (e) => {
      const el = e.target.closest('.rs-add');
      onItem.current = !!el;
      if (!el) return;
      e.preventDefault();
      const scale = el.closest('.rs-scaled').clientWidth / DOC_WIDTH;
      drag.current = { id: el.dataset.item, x: el.offsetLeft, y: el.offsetTop, startX: e.clientX, startY: e.clientY, scale };
      e.currentTarget.setPointerCapture?.(e.pointerId);
      setSelected(el.dataset.item);
    },
    onPointerMove: (e) => {
      const d = drag.current;
      if (!d) return;
      const x = clamp(Math.round(d.x + (e.clientX - d.startX) / d.scale), 0, DOC_WIDTH - 40);
      const y = clamp(Math.round(d.y + (e.clientY - d.startY) / d.scale), 0, DOC_HEIGHT - 30);
      move(d.id, x, y);
    },
    onPointerUp: () => {
      drag.current = null;
    },
    onPointerCancel: () => {
      drag.current = null;
    },
  };
  return { handlers, wasOnItem: () => onItem.current };
}

export default function ResumeTools({ data, setData, selected, setSelected }) {
  const [error, setError] = useState('');
  const input = useRef(null);
  const items = data.items || [];
  const item = items.find((it) => it.id === selected);

  const add = (next) => {
    const id = newId();
    setData((prev) => ({ ...prev, items: [...(prev.items || []), { id, ...next }] }));
    setSelected(id);
  };
  const change = (patch) => setData((prev) => ({ ...prev, items: (prev.items || []).map((it) => (it.id === selected ? { ...it, ...patch } : it)) }));
  const remove = () => {
    setData((prev) => ({ ...prev, items: (prev.items || []).filter((it) => it.id !== selected) }));
    setSelected('');
  };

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

  return (
    <div className="re-tools">
      <div className="re-tools-row">
        <button type="button" className="re-btn" disabled={items.filter((it) => it.type === 'image').length >= MAX_PHOTOS} onClick={() => input.current.click()}>
          <ion-icon name="image-outline"></ion-icon> Add photo
        </button>
        <button type="button" className="re-btn" onClick={() => add({ type: 'text', text: 'Your text', x: 60, y: DOC_HEIGHT - 120, w: 300, size: 14 })}>
          <ion-icon name="text-outline"></ion-icon> Add text
        </button>
        <input ref={input} type="file" accept="image/*" hidden onChange={pick} />
        <span className="re-tools-hint">{error || 'Kisi bhi text par click karke badlo. Photo ya text ko pakad kar khiskao.'}</span>
      </div>

      {item && (
        <div className="re-tools-row re-tools-item">
          {item.type === 'text' && <textarea className="re-tools-text" rows={2} value={item.text} onChange={(e) => change({ text: e.target.value })} aria-label="Text" />}
          <label className="re-tools-size">
            Size
            {item.type === 'text' ? (
              <input type="range" min="9" max="40" value={item.size} onChange={(e) => change({ size: Number(e.target.value), w: Math.max(item.w, Number(e.target.value) * 18) })} />
            ) : (
              <input type="range" min="50" max="400" value={item.w} onChange={(e) => change({ w: Number(e.target.value) })} />
            )}
          </label>
          {item.type === 'image' && (
            <button type="button" className="re-btn" onClick={() => change({ shape: item.shape === 'round' ? 'square' : 'round' })}>
              {item.shape === 'round' ? 'Square' : 'Round'}
            </button>
          )}
          <button type="button" className="re-btn" onClick={remove}>
            <ion-icon name="trash-outline"></ion-icon> Delete
          </button>
          <button type="button" className="re-btn re-btn-dark" onClick={() => setSelected('')}>
            Done
          </button>
        </div>
      )}
    </div>
  );
}
