/**
 * Slide a row to a new place: press the grip of a row, move up or down (mouse or finger) and let go over another row.
 * Every row must carry data-rowidx={its index}.
 *
 *   const drag = useRowDrag((from, to) => ...);
 *   <div data-rowidx={i} className={drag.rowClass(i)}> <button {...drag.grip(i)} /> ...
 */
import { useState } from 'react';

export function useRowDrag(move) {
  const [drag, setDrag] = useState(null); // { from, over }
  const grip = (i) => ({
    onPointerDown: (e) => {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* not supported */
      }
      setDrag({ from: i, over: i });
    },
    onPointerMove: (e) => {
      if (!drag) return;
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-rowidx]');
      if (!el) return;
      const over = Number(el.dataset.rowidx);
      if (over !== drag.over) setDrag({ from: drag.from, over });
    },
    onPointerUp: () => {
      if (drag && drag.from !== drag.over) move(drag.from, drag.over);
      setDrag(null);
    },
    onPointerCancel: () => setDrag(null),
    style: { touchAction: 'none', cursor: drag ? 'grabbing' : 'grab' },
  });
  const rowClass = (i) => (drag && drag.from === i ? ' is-dragging' : drag && drag.over === i ? ' is-dropto' : '');
  return { grip, rowClass };
}

/** The list with item `from` taken out and put where item `to` was. */
export const moveItem = (list, from, to) => {
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
};
