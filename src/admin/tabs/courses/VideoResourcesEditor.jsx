/**
 * Lecture notes and books of a Paid Course. Each item: a title and a PDF, from a Google Drive link (read by our server when a
 * student opens it, shown in our own viewer) or uploaded from the computer. Shown as a list or as plain text.
 *
 *   <VideoResourcesEditor items={array of {title,type,url,file,drive,chapter}} onChange={(array) => ...} kind="notes" toast={toast} />
 *
 * kind: 'notes' | 'book' shows only that kind (new rows get it); leave it out to show all rows with a kind list.
 */
import React, { Suspense, lazy, useRef, useState } from 'react';
import Icon from '../../Icon';
import { adminPost } from '../../api';
import { ChapterBar, ChapterSelect, useChapters } from './ChapterTools';
import TextListView from './TextListView';
import { moveItem, useRowDrag } from './rowDrag';
import { SITE_API } from '../../../lib/api';
import { getPdfSession } from '../../../lib/session';

const SyllabusViewer = lazy(() => import('../../../pages/SyllabusViewer')); // the same reader students get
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
  const [mode, setMode] = useState('list'); // list | text (inside Existing)
  const [page, setPage] = useState('existing'); // existing | new
  const [oneUrl, setOneUrl] = useState('');
  const [oneTitle, setOneTitle] = useState('');
  const [oneChapter, setOneChapter] = useState(null); // null = the chapter open above
  const [manyText, setManyText] = useState('');
  const [loaded, setLoaded] = useState(false); // the box holds the existing list: pressing the button replaces it
  const [dropNew, setDropNew] = useState(false);
  const [doc, setDoc] = useState(null); // { name, file } the PDF the admin is looking at
  const drag = useRowDrag((from, to) => onChange(moveItem(latest.current, from, to)));

  // look at a row's PDF in our viewer (also before it is saved): the server reads it from Drive or from our uploads
  const view = async (r) => {
    const q = r.file ? `file=${encodeURIComponent(r.file)}` : `drive=${encodeURIComponent(r.drive || r.url)}`;
    setBusy('Opening the PDF…');
    try {
      const res = await fetch(`${SITE_API}/video_resource.php?${q}`, { headers: { 'X-PM-Session': getPdfSession() || '' }, cache: 'no-store' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        say(data.message || 'Could not open this PDF.', 'error');
        return;
      }
      const blob = await res.blob();
      setDoc({ name: r.title || 'PDF', file: new Blob([blob], { type: 'application/pdf' }) });
    } catch {
      say('Could not reach the server.', 'error');
    } finally {
      setBusy('');
    }
  };
  const [busy, setBusy] = useState('');
  const pick = useRef(null);
  const attach = useRef(null);
  const [attachTo, setAttachTo] = useState(0);
  const [dragOver, setDragOver] = useState(-1); // the row a file is being dragged over
  const rowPick = useRef(null);
  const rowFor = useRef(-1);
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

  // a PDF from the computer for one line of the text list: it becomes that line's link
  const attachPdf = async (file, rowIndex) => {
    if (!file || !/\.pdf$/i.test(file.name)) return say('Choose a PDF file.', 'error');
    const target = rowIndex === undefined ? shown[attachTo] : { i: rowIndex };
    if (!target || target.i === undefined) return say('Add a line first.', 'error');
    setBusy(`Uploading ${file.name}`);
    try {
      const fd = new FormData();
      fd.append('action', 'upload_pdf');
      fd.append('pdf_file', file);
      const data = await adminPost('courses.php', fd);
      onChange(latest.current.map((x, k) => (k === target.i ? { ...x, file: data.file, url: '', drive: '', title: String(x.title || '').trim() ? x.title : data.name || file.name.replace(/\.pdf$/i, '') } : x)));
      say('PDF attached.');
    } catch (e) {
      say(e.message || 'Upload failed.', 'error');
    } finally {
      setBusy('');
    }
  };

  // a Drive link typed in the Add new page: added as a row, its name is read from Drive
  const addDrive = () => {
    const url = oneUrl.trim();
    if (!okLink(url)) return say('Paste a link that starts with https://', 'error');
    onChange([...all, { title: oneTitle.trim(), url, file: '', drive: '', chapter: oneChapter === null ? ch.newChapter : oneChapter, type }]);
    setOneUrl('');
    setOneTitle('');
    setOneChapter(null);
    setPage('existing');
    setTimeout(fillNames, 300);
  };
  const loadExisting = () => {
    setManyText(textRows.map((r, k) => `${k + 1} | ${toLine(r)}`).join('\n'));
    setLoaded(true);
  };
  const addMany = () => {
    const lines = manyText.split('\n').map((l) => l.trim().replace(/^\d+\s*[|.)]\s*/, '')).filter(Boolean);
    const parsed = fromLines(kind || 'notes')(lines).map((r) => ({ ...r, chapter: r.chapter || ch.newChapter, type }));
    if (loaded) changeText(parsed);
    else onChange([...all, ...parsed]);
    setManyText('');
    setLoaded(false);
    setPage('existing');
    setTimeout(fillNames, 300);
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
      {doc && (
        <Suspense fallback={null}>
          <SyllabusViewer name={doc.name} file={doc.file} backLabel="Admin" onClose={() => setDoc(null)} />
        </Suspense>
      )}
      <input ref={pick} type="file" accept="application/pdf" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = ''; }} />
      <input ref={rowPick} type="file" accept="application/pdf" hidden onChange={(e) => { attachPdf(e.target.files[0], rowFor.current); e.target.value = ''; }} />
      <input ref={attach} type="file" accept="application/pdf" hidden onChange={(e) => { attachPdf(e.target.files[0]); e.target.value = ''; }} />
      <div className="adm-vl-chbar">
        <div className="adm-vp-tabs adm-vr-pages" role="tablist" aria-label="Existing or new">
          <button type="button" role="tab" aria-selected={page === 'existing'} className={`adm-vp-tab${page === 'existing' ? ' is-on' : ''}`} onClick={() => setPage('existing')}>
            Existing ({shown.length})
          </button>
          <button type="button" role="tab" aria-selected={page === 'new'} className={`adm-vp-tab${page === 'new' ? ' is-on' : ''}`} onClick={() => setPage('new')}>
            Add new
          </button>
        </div>
        {page === 'existing' && kind && (
          <div className="adm-vp-tabs adm-vr-mode" role="tablist" aria-label="View">
            <button type="button" role="tab" aria-selected={mode === 'list'} className={`adm-vp-tab${mode === 'list' ? ' is-on' : ''}`} onClick={() => setMode('list')}>
              List
            </button>
            <button type="button" role="tab" aria-selected={mode === 'text'} className={`adm-vp-tab${mode === 'text' ? ' is-on' : ''}`} onClick={() => setMode('text')}>
              Text
            </button>
          </div>
        )}
      </div>
      {busy && <p className="adm-hint adm-vp-warn">{busy}</p>}
      <ChapterBar ch={ch} />

      {page === 'new' && (
        <div className="adm-vr-new">
          <div className="adm-vr-box">
            <b>{kind === 'book' ? 'One book' : 'One note'}</b>
            <input className="adm-input" placeholder={kind === 'book' ? 'Book name (leave empty to use the Drive file name)' : 'Title (leave empty to use the Drive file name)'} value={oneTitle} maxLength={150} onChange={(e) => setOneTitle(e.target.value)} aria-label="New title" />
            <input className="adm-input" placeholder="Paste the Drive link of the PDF (Anyone with the link)" value={oneUrl} onChange={(e) => setOneUrl(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addDrive(); } }} aria-label="New Drive link" />
            <ChapterSelect ch={ch} value={oneChapter === null ? ch.newChapter : oneChapter} onPick={(name) => setOneChapter(name)} label="New chapter" />
            <button type="button" className="adm-btn" disabled={!oneUrl.trim() || !!busy} onClick={addDrive}>
              <Icon name="plus" size={16} /> Add
            </button>
          </div>
          <div className="adm-vr-box">
            <b>PDF from this computer</b>
            <div
              className={`adm-vr-drop${dropNew ? ' is-over' : ''}`}
              role="button"
              tabIndex={0}
              onClick={() => pick.current?.click()}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick.current?.click(); } }}
              onDragOver={(e) => { e.preventDefault(); setDropNew(true); }}
              onDragLeave={() => setDropNew(false)}
              onDrop={(e) => { e.preventDefault(); setDropNew(false); upload(e.dataTransfer.files); setPage('existing'); }}
            >
              <Icon name="upload" size={16} /> Drag and drop one or many PDFs here, or click to choose
            </div>
          </div>
          <div className="adm-vr-box">
            <b>Many at once</b>
            <textarea className="adm-textarea adm-vr-many" rows={6} spellCheck={false} value={manyText} onChange={(e) => setManyText(e.target.value)} aria-label="Many at once" placeholder={'1 | Unit 1 notes | https://drive.google.com/file/d/xxxxxxxx/view\nUnit 2 notes | https://drive.google.com/file/d/yyyyyyyy/view | Chapter 2\n3 | https://drive.google.com/file/d/zzzzzzzz/view'} />
            <span className="adm-hint">One on each line: Order | Title | Drive link | Chapter (the chapter is optional; the order is the order of the lines). A line with only a link gets the Drive file name.</span>
            <div className="adm-vl-actions">
              <button type="button" className="adm-btn" disabled={!manyText.trim() || !!busy} onClick={addMany}>
                <Icon name="plus" size={16} /> {loaded ? 'Save this list' : 'Add these'}
              </button>
              <button type="button" className="adm-btn" onClick={loadExisting} disabled={!textRows.length}>
                Load existing ({textRows.length})
              </button>
            </div>
            {loaded && <span className="adm-hint">The existing list is loaded. Change, add or delete lines, then press “Save this list”: it replaces the list shown in Existing.</span>}
          </div>
        </div>
      )}

      {page === 'new' ? null : mode === 'text' && kind ? (
        <TextListView
          rows={textRows}
          toLine={toLine}
          fromLines={fromLines(kind)}
          onChange={changeText}
          onBlur={fillNames}
          side={
            <div className="adm-vr-attach">
              <span>PDF from this computer for line</span>
              <select className="adm-input" value={attachTo} onChange={(e) => setAttachTo(Number(e.target.value))} aria-label="Line">
                {textRows.map((row, k) => (
                  <option key={k} value={k}>{k + 1}. {String(row.title || '').slice(0, 40) || 'No title'}</option>
                ))}
              </select>
              <button type="button" className="adm-btn" disabled={!!busy || !textRows.length} onClick={() => attach.current?.click()}>Choose PDF</button>
            </div>
          }
          placeholder={'1 | Unit 1 notes | https://drive.google.com/file/d/xxxxxxxx/view\n2 | Unit 2 notes | https://drive.google.com/file/d/yyyyyyyy/view | Chapter 2\n3 | https://drive.google.com/file/d/zzzzzzzz/view'}
          hint="One on each line: No. | Title | Drive link | Chapter (the chapter is optional). Your existing ones are listed here too. Change a line to edit it, write a new line to add one, delete a line to remove it. A line with only a link gets the file's name from Drive. An uploaded PDF shows as file:uploads/pdfs/…"
        />
      ) : (
        <>
          {shown.length === 0 && <p className="adm-hint adm-vl-empty">No {noun} {ch.view === 'all' ? 'yet' : 'in this chapter yet'}. Open “Add new” above.</p>}
          {shown.map(({ r, i }, n) => (
            <div className={`adm-vl-row adm-vr-row${drag.rowClass(i)}`} key={i} data-rowidx={i}>
              <div className="adm-vr-side">
                <button type="button" className="adm-vl-btn adm-vr-grip" aria-label="Slide to change the order" title="Slide up or down to change the order" {...drag.grip(i)}>
                  <Icon name="grip" size={16} />
                </button>
                <span className="adm-vl-n">{n + 1}</span>
              </div>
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
                <div
                  className={`adm-vr-drop${dragOver === i ? ' is-over' : ''}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => { rowFor.current = i; rowPick.current?.click(); }}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); rowFor.current = i; rowPick.current?.click(); } }}
                  onDragOver={(e) => { e.preventDefault(); setDragOver(i); }}
                  onDragLeave={() => setDragOver(-1)}
                  onDrop={(e) => { e.preventDefault(); setDragOver(-1); const f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f) attachPdf(f, i); }}
                >
                  <Icon name="upload" size={16} /> Drag and drop a PDF here, or click to choose
                </div>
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
                {(r.file || r.drive || isDrive(r.url)) && (
                  <button type="button" className="adm-vl-btn" onClick={() => view(r)} disabled={!!busy} aria-label="View the PDF" title="View the PDF">
                    <Icon name="search" size={16} />
                  </button>
                )}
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
