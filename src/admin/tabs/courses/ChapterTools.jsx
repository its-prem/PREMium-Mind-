/**
 * Chapters for a list of rows (lectures, lecture notes or books). A row keeps its chapter name in row.chapter.
 *
 *   const ch = useChapters(rows, onChange, toast, (row) => true);   // the last argument limits which rows belong to this list
 *   <ChapterBar ch={ch} />                       // the "show chapter" list and the chapter manager
 *   <ChapterSelect ch={ch} value={row.chapter} onPick={(name) => ...} />   // inside every row
 *
 * ch.visible = [ { r, i } ] the rows to show now (i = index in the whole list); ch.newChapter = the chapter that is open
 * (new rows join it). Deleting a chapter only takes the name away: its rows stay.
 */
import React, { useState } from 'react';
import Icon from '../../Icon';
import '../../admin-pro.css';

const nameOf = (r) => String(r.chapter || '').trim();

export function useChapters(all, onChange, toast, inScope = () => true) {
  const [view, setView] = useState('all'); // 'all' | '__none' | a chapter name
  const [extra, setExtra] = useState([]); // chapters made here that have no row yet
  const [manage, setManage] = useState(false);
  const [newName, setNewName] = useState('');

  const scoped = all.map((r, i) => ({ r, i })).filter(({ r }) => inScope(r));
  const chapters = [...new Set([...scoped.map(({ r }) => nameOf(r)).filter(Boolean), ...extra])];
  const count = (name) => scoped.filter(({ r }) => nameOf(r) === name).length;
  const noneCount = scoped.filter(({ r }) => !nameOf(r)).length;
  const visible = scoped.filter(({ r }) => view === 'all' || (view === '__none' ? !nameOf(r) : nameOf(r) === view));
  const newChapter = view !== 'all' && view !== '__none' ? view : '';

  const addChapter = (name) => {
    const n = String(name || '').trim().slice(0, 80);
    if (!n) return '';
    if (!chapters.includes(n)) setExtra((e) => [...e, n]);
    return n;
  };
  const renameChapter = (from, to) => {
    const n = String(to || '').trim().slice(0, 80);
    if (!n || n === from) return;
    if (chapters.includes(n)) return toast('A chapter with this name already exists.', 'error');
    onChange(all.map((r) => (inScope(r) && nameOf(r) === from ? { ...r, chapter: n } : r)));
    setExtra((e) => e.map((x) => (x === from ? n : x)));
    if (view === from) setView(n);
  };
  const deleteChapter = (name) => {
    const c = count(name);
    if (!window.confirm(`Delete the chapter “${name}”?${c ? ` Its ${c} item(s) stay, without a chapter.` : ''}`)) return;
    onChange(all.map((r) => (inScope(r) && nameOf(r) === name ? { ...r, chapter: '' } : r)));
    setExtra((e) => e.filter((x) => x !== name));
    if (view === name) setView('all');
  };

  return { view, setView, manage, setManage, newName, setNewName, chapters, count, noneCount, total: scoped.length, visible, newChapter, addChapter, renameChapter, deleteChapter };
}

export function ChapterBar({ ch }) {
  return (
    <>
      <div className="adm-vl-chbar">
        <select className="adm-input" value={ch.view} onChange={(e) => ch.setView(e.target.value)} aria-label="Show chapter">
          <option value="all">All ({ch.total})</option>
          {ch.chapters.map((c) => (
            <option key={c} value={c}>
              {c} ({ch.count(c)})
            </option>
          ))}
          {ch.chapters.length > 0 && ch.noneCount > 0 && <option value="__none">No chapter ({ch.noneCount})</option>}
        </select>
        <button type="button" className="adm-btn ghost" onClick={() => ch.setManage(!ch.manage)} aria-expanded={ch.manage}>
          Chapters ({ch.chapters.length})
        </button>
      </div>
      {ch.manage && (
        <div className="adm-vl-chmanage">
          {ch.chapters.length === 0 && <p className="adm-hint">No chapter yet. Make one below, then pick it in the “Chapter” list of a row.</p>}
          {ch.chapters.map((c) => (
            <div className="adm-vl-chrow" key={c}>
              <input className="adm-input" defaultValue={c} maxLength={80} onBlur={(e) => ch.renameChapter(c, e.target.value)} aria-label={`Rename chapter ${c}`} />
              <span className="adm-hint">{ch.count(c)} items</span>
              <button type="button" className="adm-vl-btn del" onClick={() => ch.deleteChapter(c)} aria-label={`Delete chapter ${c}`}>
                <Icon name="trash" size={16} />
              </button>
            </div>
          ))}
          <div className="adm-vl-chrow">
            <input
              className="adm-input"
              placeholder="New chapter name (e.g. Chapter 1)"
              value={ch.newName}
              maxLength={80}
              onChange={(e) => ch.setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (ch.addChapter(ch.newName)) ch.setNewName('');
                }
              }}
              aria-label="New chapter name"
            />
            <button
              type="button"
              className="adm-btn"
              onClick={() => {
                const n = ch.addChapter(ch.newName);
                if (n) {
                  ch.setNewName('');
                  ch.setView(n);
                }
              }}
            >
              <Icon name="plus" size={16} /> Create chapter
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function ChapterSelect({ ch, value, onPick, label }) {
  return (
    <select
      className="adm-input adm-vl-chsel"
      value={String(value || '').trim()}
      onChange={(e) => {
        if (e.target.value === '__new') {
          const n = ch.addChapter(window.prompt('Name of the new chapter (e.g. Chapter 2):') || '');
          if (n) onPick(n);
          return;
        }
        onPick(e.target.value);
      }}
      aria-label={label}
    >
      <option value="">No chapter</option>
      {ch.chapters.map((c) => (
        <option key={c} value={c}>
          {c}
        </option>
      ))}
      <option value="__new">+ Create new chapter…</option>
    </select>
  );
}
