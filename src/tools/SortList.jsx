import React, { useRef, useState } from 'react';

const Grip = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
);

/**
 * The chosen files, in order. Hold the handle and drag to move a row (arrow keys work on it too).
 * items: [{ id, name, meta, thumb, bad }]
 */
export default function SortList({ items, onMove, onRemove }) {
  const list = useRef(null);
  const [held, setHeld] = useState(null);

  const grab = (e, id) => {
    e.preventDefault();
    let at = items.findIndex((x) => x.id === id);
    setHeld(id);
    // listen on the window: the row itself is moved in the page while it is held
    const move = (ev) => {
      const rows = [...list.current.children];
      const box = rows.map((r) => r.getBoundingClientRect());
      let to = at;
      while (to > 0 && ev.clientY < box[to - 1].top + box[to - 1].height / 2) to -= 1;
      while (to < rows.length - 1 && ev.clientY > box[to + 1].top + box[to + 1].height / 2) to += 1;
      if (to !== at) {
        onMove(at, to);
        at = to;
      }
    };
    const end = () => {
      setHeld(null);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  const onKey = (e, i) => {
    const to = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : -1;
    if (to < 0 || to >= items.length) return;
    e.preventDefault();
    onMove(i, to);
  };

  return (
    <ul className="tl-sort" ref={list}>
      {items.map((it, i) => (
        <li key={it.id} className={held === it.id ? 'is-held' : ''}>
          {items.length > 1 && (
            <button
              type="button"
              className="tl-grip"
              aria-label={`Move ${it.name}: drag, or use the up and down arrow keys`}
              onPointerDown={(e) => grab(e, it.id)}
              onKeyDown={(e) => onKey(e, i)}
            >
              <Grip />
            </button>
          )}
          <span className="tl-sort-pic">
            {it.thumb ? <img src={it.thumb} alt="" draggable="false" /> : <ion-icon name="document-text-outline"></ion-icon>}
            <i>{i + 1}</i>
          </span>
          <span className="tl-sort-text">
            <b>{it.name}</b>
            <small className={it.bad ? 'is-bad' : ''}>{it.meta}</small>
          </span>
          <button type="button" className="tl-icon-btn" aria-label={`Remove ${it.name}`} onClick={() => onRemove(it.id)}>
            <ion-icon name="close-outline"></ion-icon>
          </button>
        </li>
      ))}
    </ul>
  );
}
