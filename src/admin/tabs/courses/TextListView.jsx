/**
 * A list shown as plain text, one item on each line: number | title | link | chapter. Change a line and the item changes; write a new line at the end and an
 * item is added; delete a line and the item is gone.
 *
 *   <TextListView rows={rows} toLine={(row) => 'Title | link'} fromLines={(lines, oldRows) => newRows} onChange={...} hint="..." onBlur={...} />
 *
 * The text you type is never rewritten while you type: it is made again from the rows only when the rows change somewhere else
 * (for example a playlist was added above).
 */
import React, { useEffect, useRef, useState } from 'react';
import '../../admin-pro.css';

export default function TextListView({ rows, toLine, fromLines, onChange, hint, placeholder, onBlur, side }) {
  const numbered = (list) => list.map((r, i) => `${i + 1} | ${toLine(r)}`);
  const keyOf = (list) => JSON.stringify(list.map(toLine));
  const [text, setText] = useState(() => numbered(rows).join('\n'));
  const last = useRef(keyOf(rows));

  useEffect(() => {
    const k = keyOf(rows);
    if (k !== last.current) {
      last.current = k;
      setText(numbered(rows).join('\n'));
    }
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (value) => {
    setText(value);
    // every line starts with its number (1 | ...): the number is only for you, the order is the order of the lines
    const lines = value.split('\n').map((l) => l.trim().replace(/^\d+\s*(\||\.|\))\s*/, '')).filter(Boolean);
    const parsed = fromLines(lines, rows);
    last.current = keyOf(parsed);
    onChange(parsed);
  };

  const lines = Math.max(8, text.split('\n').length + 2);
  return (
    <div className="adm-vl-text">
      <textarea
        className="adm-textarea"
        rows={Math.min(lines, 28)}
        spellCheck={false}
        value={text}
        placeholder={placeholder}
        onChange={(e) => change(e.target.value)}
        onBlur={onBlur}
        aria-label="List as text, one on each line"
      />
      {side}
      {hint && <span className="adm-hint">{hint}</span>}
    </div>
  );
}
