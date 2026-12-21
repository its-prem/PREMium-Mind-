/**
 * Lecture notes and books of a Video course: a title, a link and a kind (Notes / Book) for each row.
 *
 *   <VideoResourcesEditor items={array of {title,url,type}} onChange={(array) => ...} />
 */
import React from 'react';
import Icon from '../../Icon';
import '../../admin-pro.css';

const okLink = (u) => /^https?:\/\/[^\s<>"']+$/i.test(String(u || '').trim());

/** An error text for the first row that is not complete, or '' when the list is fine. */
export const checkResources = (rows) => {
  for (let i = 0; i < rows.length; i += 1) {
    if (!String(rows[i].title || '').trim()) return `Note ${i + 1}: write the title.`;
    if (!okLink(rows[i].url)) return `Note ${i + 1}: the link must start with https://`;
  }
  return '';
};

export default function VideoResourcesEditor({ items, onChange }) {
  const rows = Array.isArray(items) ? items : [];
  const setRow = (i, patch) => onChange(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  return (
    <div className="adm-field full adm-vl">
      {rows.length === 0 && <p className="adm-hint adm-vl-empty">No notes or books yet.</p>}
      {rows.map((r, i) => (
        <div className="adm-vl-row adm-vr-row" key={i}>
          <span className="adm-vl-n">{i + 1}</span>
          <div className="adm-vl-fields">
            <input className="adm-input" placeholder="Title (e.g. Unit 1 notes)" value={r.title || ''} maxLength={150} onChange={(e) => setRow(i, { title: e.target.value })} aria-label={`Note ${i + 1} title`} />
            <input className={`adm-input${r.url && !okLink(r.url) ? ' is-bad' : ''}`} placeholder="Link (https://...)" value={r.url || ''} onChange={(e) => setRow(i, { url: e.target.value })} aria-label={`Note ${i + 1} link`} />
            <select className="adm-input" value={r.type === 'book' ? 'book' : 'notes'} onChange={(e) => setRow(i, { type: e.target.value })} aria-label={`Note ${i + 1} kind`}>
              <option value="notes">Lecture notes</option>
              <option value="book">Book</option>
            </select>
          </div>
          <div className="adm-vl-btns">
            <button type="button" className="adm-vl-btn del" onClick={() => onChange(rows.filter((_, k) => k !== i))} aria-label="Remove">
              <Icon name="trash" size={16} />
            </button>
          </div>
        </div>
      ))}
      <div className="adm-vl-actions">
        <button type="button" className="adm-btn" onClick={() => onChange([...rows, { title: '', url: '', type: 'notes' }])}>
          <Icon name="plus" size={16} /> Add notes / book
        </button>
      </div>
    </div>
  );
}
