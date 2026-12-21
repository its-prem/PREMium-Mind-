/**
 * Lecture notes and books of a Paid Course. Each item: a title and a PDF, from a Google Drive link (read by our server when a
 * student opens it, shown in our own viewer) or uploaded from the computer. Shown as a list or as plain text.
 *
 *   <VideoResourcesEditor items={array of {title,type,url,file,drive,chapter}} onChange={(array) => ...} kind="notes" toast={toast} />
 *
 * kind: 'notes' | 'book' shows only that kind (new rows get it); leave it out to show all rows with a kind list.
 */
import React, { useRef, useState } from 'react';
import Icon from '../../Icon';
import { adminPost } from '../../api';
import { ChapterBar, ChapterSelect, useChapters } from './ChapterTools';
import TextListView from './TextListView';
import '../../admin-pro.css';

const okLink = (u) => /^https?:\/\/[^\s<>"']+$/i.test(String(u || '').trim());
const isDrive = (u) => /^https:\/\/(drive|docs)\.google\.com\//i.test(String(u || '').trim());
const LINKISH = /^(https?:\/\/\S+|file:uploads\/pdfs\/\S+)$/i;

/** An error text for the first row that is not complete, or '' when the list is fine. */
export const checkResources = (rows) => {
  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];
    if (!String(r.title || '').trim()) return `Note ${i + 1}: write the title.`;
    if (!r.file && !r.drive && !okLink(r.url)) return `Note ${i + 1}: add the Google Drive link (https://...) or upload a PDF.`;
    if (r.url && !okLink(r.url)) return `Note ${i + 1}: the link must start with https://`;
  }
  return '';
};

/** The rows as the server wants them. */
export const resourcesPayload = (rows) =>
  (Array.isArray(rows) ? rows : []).map((r) => ({ title: String(r.title || '').trim(), url: String(r.url || '').trim(), file: String(r.file || ''), drive: String(r.drive || ''), chapter: String(r.chapter || '').trim(), type: r.type === 'book' ? 'book' : 'notes' }));

// ----- the text form: Title | link | Chapter   (link = a Drive link, a web link, or file:uploads/pdfs/... for an uploaded PDF)
const linkOf = (r) => (r.url ? r.url : r.file ? `file:${r.file}` : r.drive ? `https://drive.google.com/file/d/${r.drive}/view` : '');
const toLine = (r) => [String(r.title || '').trim(), linkOf(r), String(r.chapter || '').trim()].filter((x, i) => i < 2 || x).join(' | ').replace(/ \| $/, '');
const fromLines = (kind) => (lines) =>
  lines.map((line) => {
    const parts = line.split('|').map((p) => p.trim());
    let k = -1;
    parts.forEach((p, i) => {
      if (LINKISH.test(p)) k = i;
    });
    const row = { title: '', url: '', file: '', drive: '', chapter: '', type: kind === 'book' ? 'book' : 'notes' };
    if (k < 0) {
      row.title = parts.join(' | ');
      return row;
    }
    row.title = parts.slice(0, k).join(' | ');
    row.chapter = parts[k + 1] || '';
    if (/^file:/i.test(parts[k])) row.file = parts[k].slice(5);
    else row.url = parts[k];
    return row;
  });

export default function VideoResourcesEditor({ items, onChange, kind, toast }) {
  const all = Array.isArray(items) ? items : [];
  const say = toast || (() => {});
  const ch = useChapters(all, onChange, say, (r) => !kind || (kind === 'book') === (r.type === 'book'));
  const shown = ch.visible;
  const noun = kind === 'book' ? 'book' : kind === 'notes' ? 'lecture notes' : 'notes or book';
  const [mode, setMode] = useState('list'); // list | text
  const [busy, setBusy] = useState('');
  const pick = useRef(null);
  const latest = useRef(all);
  latest.current = all;
  const type = kind === 'book' ? 'book' : 'notes';
  const setRow = (i, patch) => onChange(all.map((r, k) => (k === i ? { ...r, ...patch } : r)));

  // a Drive link with no title: our server reads the file's name from Drive
  const fillNames = async () => {
    const list = latest.current;
    const need = list.filter((r) => !String(r.title || '').trim() && isDrive(r.url));
    if (!need.length) return;
    setBusy('Reading the file names from Drive…');
    try {
      const data = await adminPost('drive_info.php', { urls: need.map((r) => r.url) });
      const byUrl = new Map(need.map((r, k) => [r.url, (data.names && data.names[k] && data.names[k].name) || '']));
      onChange(latest.current.map((r) => (!String(r.title || '').trim() && byUrl.get(r.url) ? { ...r, title: byUrl.get(r.url) } : r)));
      const bad = (data.names || []).find((n) => n.error);
      if (bad && !(data.names || []).some((n) => n.name)) say(bad.error, 'error');
      else if (bad) say('Some file names could not be read. Write their titles by hand.', 'error');
    } catch (e) {
      say(e.message || 'Could not read the file names.', 'error');
    } finally {
      setBusy('');
    }
  };

  const upload = async (files) => {
    const list = Array.from(files || []).filter((f) => /\.pdf$/i.test(f.name));
    if (!list.length) return say('Choose PDF files.', 'error');
    let acc = latest.current;
    let done = 0;
    for (const f of list) {
      setBusy(`Uploading ${done + 1} of ${list.length}: ${f.name}`);
      try {
        const fd = new FormData();
        fd.append('action', 'upload_pdf');
        fd.append('pdf_file', f);
        const data = await adminPost('courses.php', fd);
        acc = [...acc, { title: data.name || f.name.replace(/\.pdf$/i, ''), url: '', file: data.file, drive: '', chapter: ch.newChapter, type }];
        onChange(acc);
        done += 1;
      } catch (e) {
        say(`${f.name}: ${e.message}`, 'error');
      }
    }
    setBusy('');
    if (done) say(`${done} PDF(s) uploaded.`);
  };

  const addMenu = (value) => {
    if (value === 'drive') {
      setMode('list');
      onChange([...all, { title: '', url: '', file: '', drive: '', chapter: ch.newChapter, type }]);
    } else if (value === 'upload') pick.current?.click();
    else if (value === 'many') setMode('text');
  };

  const textRows = shown.map(({ r }) => r);
  // the text view shows the rows of the open tab / chapter; the rest of the list is kept as it is
  const changeText = (parsed) => {
    const keepAll = all.filter((r, i) => !shown.some((s) => s.i === i));
    const withChapter = parsed.map((r) => (r.chapter || !ch.newChapter ? r : { ...r, chapter: ch.newChapter }));
    onChange([...keepAll, ...withChapter]);
  };

  return (
    <div className="adm-field full adm-vl">
      <input ref={pick} type="file" accept="application/pdf" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = ''; }} />
      <div className="adm-vl-chbar">
        <select className="adm-input adm-vr-add" value="" onChange={(e) => addMenu(e.target.value)} aria-label="Add" disabled={!!busy}>
          <option value="">+ Add {noun}…</option>
          <option value="drive">Google Drive link</option>
          <option value="upload">Upload PDF(s) from this computer</option>
          <option value="many">Add many at once (text)</option>
        </select>
        <div className="adm-vp-tabs adm-vr-mode" role="tablist" aria-label="View">
          <button type="button" role="tab" aria-selected={mode === 'list'} className={`adm-vp-tab${mode === 'list' ? ' is-on' : ''}`} onClick={() => setMode('list')}>
            List
          </button>
          {kind && (
            <button type="button" role="tab" aria-selected={mode === 'text'} className={`adm-vp-tab${mode === 'text' ? ' is-on' : ''}`} onClick={() => setMode('text')}>
              Text
            </button>
          )}
        </div>
      </div>
      {busy && <p className="adm-hint adm-vp-warn">{busy}</p>}
      <ChapterBar ch={ch} />

      {mode === 'text' && kind ? (
        <TextListView
          rows={textRows}
          toLine={toLine}
          fromLines={fromLines(kind)}
          onChange={changeText}
          onBlur={fillNames}
          placeholder={'Unit 1 notes | https://drive.google.com/file/d/xxxxxxxx/view\nUnit 2 notes | https://drive.google.com/file/d/yyyyyyyy/view | Chapter 2\nhttps://drive.google.com/file/d/zzzzzzzz/view'}
          hint="One on each line: Title | Drive link | Chapter (the chapter is optional). Change a line to edit it, write a new line to add one, delete a line to remove it. A line with only a link gets the file's name from Drive. An uploaded PDF shows as file:uploads/pdfs/…"
        />
      ) : (
        <>
          {shown.length === 0 && <p className="adm-hint adm-vl-empty">No {noun} {ch.view === 'all' ? 'yet' : 'in this chapter yet'}. Use “+ Add” above.</p>}
          {shown.map(({ r, i }, n) => (
            <div className="adm-vl-row adm-vr-row" key={i}>
              <span className="adm-vl-n">{n + 1}</span>
              <div className="adm-vl-fields">
                <input className="adm-input" placeholder={kind === 'book' ? 'Book name' : 'Title (the Drive file name is filled in for you)'} value={r.title || ''} maxLength={150} onChange={(e) => setRow(i, { title: e.target.value })} aria-label={`Title ${n + 1}`} />
                <input
                  className={`adm-input${r.url && !okLink(r.url) ? ' is-bad' : ''}`}
                  placeholder={r.file || r.drive ? 'Saved. Paste a new Drive link to replace it' : 'Google Drive link of the PDF (Anyone with the link)'}
                  value={r.url || ''}
                  onChange={(e) => setRow(i, { url: e.target.value })}
                  onBlur={fillNames}
                  onPaste={() => setTimeout(fillNames, 400)}
                  aria-label={`Link ${n + 1}`}
                />
                <ChapterSelect ch={ch} value={r.chapter} onPick={(name) => setRow(i, { chapter: name })} label={`Chapter of ${n + 1}`} />
                <div className="adm-vr-state">
                  {r.url && isDrive(r.url) && <span className="adm-chip ok">Drive PDF: students read it in our viewer</span>}
                  {r.url && !isDrive(r.url) && okLink(r.url) && <span className="adm-chip">Opens as an outside link</span>}
                  {!r.url && r.drive && <span className="adm-chip ok">Drive PDF saved: opens in our viewer</span>}
                  {!r.url && r.file && <span className="adm-chip ok">Uploaded PDF: opens in our viewer</span>}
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
        </>
      )}
    </div>
  );
}
