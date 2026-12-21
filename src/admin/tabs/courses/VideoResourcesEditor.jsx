/**
 * Lecture notes and books of a Video course. Each row: a title and a Google Drive link of the PDF (or an ordinary web link).
 * A Drive PDF is read from Drive by our server when a student opens it, and shown in our own viewer (never on Drive).
 *
 *   <VideoResourcesEditor items={array of {title,type,url,file}} onChange={(array) => ...} kind="notes" />
 *
 * kind: 'notes' | 'book' shows only that kind (new rows get it); leave it out to show all rows with a kind list.
 */
import React from 'react';
import Icon from '../../Icon';
import { ChapterBar, ChapterSelect, useChapters } from './ChapterTools';
import '../../admin-pro.css';

const okLink = (u) => /^https?:\/\/[^\s<>"']+$/i.test(String(u || '').trim());

/** An error text for the first row that is not complete, or '' when the list is fine. */
export const checkResources = (rows) => {
  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];
    if (!String(r.title || '').trim()) return `Note ${i + 1}: write the title.`;
    if (!r.file && !r.drive && !okLink(r.url)) return `Note ${i + 1}: add the Google Drive link (https://...).`;
    if (r.url && !okLink(r.url)) return `Note ${i + 1}: the link must start with https://`;
  }
  return '';
};

/** The rows as the server wants them. */
export const resourcesPayload = (rows) =>
  (Array.isArray(rows) ? rows : []).map((r) => ({ title: String(r.title || '').trim(), url: String(r.url || '').trim(), file: String(r.file || ''), drive: String(r.drive || ''), chapter: String(r.chapter || '').trim(), type: r.type === 'book' ? 'book' : 'notes' }));

const isDrive = (u) => /^https:\/\/(drive|docs)\.google\.com\//i.test(String(u || '').trim());

export default function VideoResourcesEditor({ items, onChange, kind, toast }) {
  const all = Array.isArray(items) ? items : [];
  const ch = useChapters(all, onChange, toast || (() => {}), (r) => !kind || (kind === 'book') === (r.type === 'book'));
  const shown = ch.visible;
  const setRow = (i, patch) => onChange(all.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const noun = kind === 'book' ? 'book' : kind === 'notes' ? 'lecture notes' : 'notes or book';

  return (
    <div className="adm-field full adm-vl">
      <ChapterBar ch={ch} />
      {shown.length === 0 && <p className="adm-hint adm-vl-empty">No {noun} {ch.view === 'all' ? 'yet' : 'in this chapter yet'}.</p>}
      {shown.map(({ r, i }, n) => (
        <div className="adm-vl-row adm-vr-row" key={i}>
          <span className="adm-vl-n">{n + 1}</span>
          <div className="adm-vl-fields">
            <input className="adm-input" placeholder={kind === 'book' ? 'Book name' : 'Title (e.g. Unit 1 notes)'} value={r.title || ''} maxLength={150} onChange={(e) => setRow(i, { title: e.target.value })} aria-label={`Title ${n + 1}`} />
            <input
              className={`adm-input${r.url && !okLink(r.url) ? ' is-bad' : ''}`}
              placeholder={r.file || r.drive ? 'Saved. Paste a new Drive link to replace it' : 'Google Drive link of the PDF (Anyone with the link)'}
              value={r.url || ''}
              onChange={(e) => setRow(i, { url: e.target.value })}
              aria-label={`Link ${n + 1}`}
            />
            <ChapterSelect ch={ch} value={r.chapter} onPick={(name) => setRow(i, { chapter: name })} label={`Chapter of ${n + 1}`} />
            <div className="adm-vr-state">
              {r.url && isDrive(r.url) && <span className="adm-chip ok">Drive PDF: students read it in our viewer</span>}
              {r.url && !isDrive(r.url) && okLink(r.url) && <span className="adm-chip">Opens as an outside link</span>}
              {!r.url && (r.drive || r.file) && <span className="adm-chip ok">Drive PDF saved: opens in our viewer</span>}
              {!kind && (
                <select className="adm-input" value={r.type === 'book' ? 'book' : 'notes'} onChange={(e) => setRow(i, { type: e.target.value })} aria-label={`Kind ${n + 1}`}>
                  <option value="notes">Lecture notes</option>
                  <option value="book">Book</option>
                </select>
              )}
            </div>
          </div>
          <div className="adm-vl-btns">
            <button type="button" className="adm-vl-btn del" onClick={() => onChange(all.filter((_, k) => k !== i))} aria-label="Remove">
              <Icon name="trash" size={16} />
            </button>
          </div>
        </div>
      ))}
      <div className="adm-vl-actions">
        <button type="button" className="adm-btn" onClick={() => onChange([...all, { title: '', url: '', file: '', chapter: ch.newChapter, type: kind === 'book' ? 'book' : 'notes' }])}>
          <Icon name="plus" size={16} /> Add {kind === 'book' ? 'book' : kind === 'notes' ? 'lecture notes' : 'notes / book'}
        </button>
      </div>
    </div>
  );
}
