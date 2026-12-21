/**
 * The lectures of a Video course: one row for each lecture (title + YouTube link), in the order students see them.
 * The value is an array of { title, url, chapter }; the product form sends it as JSON and the server checks every link again.
 *
 *   <VideoLecturesEditor lectures={array} onChange={(array) => ...} toast={toast} />
 */
import React, { useState } from 'react';
import Icon from '../../Icon';
import { youtubeId } from '../../../lib/youtube';
import { adminPost } from '../../api';
import { ChapterBar, ChapterSelect, useChapters } from './ChapterTools';
import TextListView from './TextListView';
import { moveItem, useRowDrag } from './rowDrag';
import '../../admin-pro.css';

// the server stores { title, id }: the form works with { title, url }
export const toRows = (list) =>
  (Array.isArray(list) ? list : []).map((l) => ({ title: String(l.title || ''), url: l.url || (l.id ? `https://youtu.be/${l.id}` : ''), chapter: String(l.chapter || '') }));

/** The rows as the server wants them. */
export const lecturesPayload = (rows) => toRows(rows).map((r) => ({ title: r.title.trim(), url: r.url.trim(), chapter: r.chapter.trim() }));

/** An error text for the first lecture that is not complete, or '' when the list is fine. */
export const checkRows = (rows) => {
  for (let i = 0; i < rows.length; i += 1) {
    if (!String(rows[i].title || '').trim()) return `Lecture ${i + 1}: write the title.`;
    if (!youtubeId(rows[i].url)) return `Lecture ${i + 1}: the link is not a valid YouTube link.`;
  }
  return '';
};

export default function VideoLecturesEditor({ lectures, onChange, toast }) {
  const rows = toRows(lectures);
  const [mode, setMode] = useState('list'); // list | text (inside Existing)
  const [page, setPage] = useState('existing'); // existing | new
  const [oneTitle, setOneTitle] = useState('');
  const [oneUrl, setOneUrl] = useState('');
  const [manyText, setManyText] = useState('');
  const [loaded, setLoaded] = useState(false); // the box holds the existing list: pressing the button replaces it
  const [listUrl, setListUrl] = useState('');
  const [fetching, setFetching] = useState(false);
  const ch = useChapters(rows, onChange, toast);
  const { visible, newChapter } = ch;

  // a whole playlist with one link: the server reads the public playlist and sends every video with its title
  const importPlaylist = async () => {
    if (!listUrl.trim()) return toast('Paste the playlist link first.', 'error');
    setFetching(true);
    try {
      const data = await adminPost('yt_playlist.php', { url: listUrl.trim() });
      const have = new Set(rows.map((r) => youtubeId(r.url)));
      const fresh = (data.videos || []).filter((v) => !have.has(v.id)).map((v) => ({ title: v.title, url: `https://youtu.be/${v.id}`, chapter: newChapter }));
      onChange([...rows, ...fresh]);
      setListUrl('');
      const skipped = (data.videos || []).length - fresh.length;
      toast(`${fresh.length} lecture(s) added from the playlist${data.playlist_title ? ` “${data.playlist_title}”` : ''}${skipped ? `, ${skipped} already in the list` : ''}.`);
    } catch (e) {
      toast(e.message || 'Could not read the playlist.', 'error');
    } finally {
      setFetching(false);
    }
  };

  const setRow = (i, patch) => onChange(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const drag = useRowDrag((from, to) => onChange(moveItem(rows, from, to)));
  const remove = (i) => onChange(rows.filter((_, k) => k !== i));
  // moves a lecture past the next one that is shown (with a chapter open, only that chapter's lectures count)
  const move = (i, by) => {
    let j = i + by;
    while (j >= 0 && j < rows.length && !visible.some((v) => v.i === j)) j += by;
    if (j < 0 || j >= rows.length) return;
    const next = rows.slice();
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const add = () => onChange([...rows, { title: '', url: '', chapter: newChapter }]);

  // the text form: Title | YouTube link | Chapter  (one lecture on each line; a line with only a link gets the title "Lecture N")
  const toLine = (r) => [r.title.trim(), r.url.trim(), r.chapter.trim()].filter((x, i) => i < 2 || x).join(' | ').replace(/ \| $/, '');
  const fromLines = (lines) =>
    lines.map((line, n) => {
      const parts = line.split('|').map((p) => p.trim());
      let k = -1;
      parts.forEach((p, i) => {
        if (/^(https?:\/\/|(www\.|m\.)?(youtube\.com|youtu\.be)\/)\S+$/i.test(p)) k = i;
      });
      if (k < 0) return { title: parts.join(' | '), url: '', chapter: '' };
      return { title: parts.slice(0, k).join(' | ') || `Lecture ${n + 1}`, url: parts[k], chapter: parts[k + 1] || '' };
    });
  const textRows = visible.map(({ r }) => r);
  const changeText = (parsed) => {
    const keepAll = rows.filter((r, i) => !visible.some((v) => v.i === i));
    onChange([...keepAll, ...parsed.map((r) => (r.chapter || !newChapter ? r : { ...r, chapter: newChapter }))]);
  };

  return (
    <div className="adm-field full adm-vl">
      <ChapterBar ch={ch} />
      <div className="adm-vl-actions">
        <div className="adm-vp-tabs adm-vr-pages" role="tablist" aria-label="Existing or new">
          <button type="button" role="tab" aria-selected={page === 'existing'} className={`adm-vp-tab${page === 'existing' ? ' is-on' : ''}`} onClick={() => setPage('existing')}>
            Existing ({rows.length})
          </button>
          <button type="button" role="tab" aria-selected={page === 'new'} className={`adm-vp-tab${page === 'new' ? ' is-on' : ''}`} onClick={() => setPage('new')}>
            Add new
          </button>
        </div>
        {page === 'existing' && (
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
      {page === 'new' && (
        <div className="adm-vr-new">
        <div className="adm-vl-playlist">
          <input
            className="adm-input"
            placeholder="Paste a YouTube playlist link to add all its videos"
            value={listUrl}
            onChange={(e) => setListUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                importPlaylist();
              }
            }}
            aria-label="YouTube playlist link"
          />
          <button type="button" className="adm-btn" onClick={importPlaylist} disabled={fetching}>
            {fetching ? 'Reading...' : 'Add playlist'}
          </button>
        </div>
          <div className="adm-vr-box">
            <b>One lecture</b>
            <input className="adm-input" placeholder="Lecture title" value={oneTitle} maxLength={150} onChange={(e) => setOneTitle(e.target.value)} aria-label="New lecture title" />
            <input className="adm-input" placeholder="YouTube link" value={oneUrl} onChange={(e) => setOneUrl(e.target.value)} aria-label="New lecture link" />
            <button type="button" className="adm-btn" disabled={!oneUrl.trim()} onClick={() => { onChange([...rows, { title: oneTitle.trim() || `Lecture ${rows.length + 1}`, url: oneUrl.trim(), chapter: newChapter }]); setOneTitle(''); setOneUrl(''); }}>
              <Icon name="plus" size={16} /> Add this lecture
            </button>
          </div>
          <div className="adm-vr-box">
            <b>Many at once</b>
            <textarea className="adm-textarea adm-vr-many" rows={6} spellCheck={false} value={manyText} onChange={(e) => setManyText(e.target.value)} aria-label="Many lectures" placeholder={'1 | Introduction | https://youtu.be/xxxxxxxxxxx\n2 | Loops | https://www.youtube.com/watch?v=yyyyyyyyyyy | Chapter 2\n3 | https://youtu.be/zzzzzzzzzzz'} />
            <span className="adm-hint">One lecture on each line: Order | Title | YouTube link | Chapter (the chapter is optional; the order is the order of the lines). A line with only a link gets the title “Lecture N”.</span>
            <div className="adm-vl-actions">
              <button type="button" className="adm-btn" disabled={!manyText.trim()} onClick={() => { const lines = manyText.split('\n').map((l) => l.trim().replace(/^\d+\s*[|.)]\s*/, '')).filter(Boolean); const parsed = fromLines(lines).map((r, n) => ({ ...r, title: /^Lecture \d+$/.test(r.title) ? `Lecture ${(loaded ? 0 : rows.length) + n + 1}` : r.title, chapter: r.chapter || newChapter })); if (loaded) changeText(parsed); else onChange([...rows, ...parsed]); setManyText(''); setLoaded(false); setPage('existing'); }}>
                <Icon name="plus" size={16} /> {loaded ? 'Save this list' : 'Add these lectures'}
              </button>
              <button type="button" className="adm-btn" disabled={!textRows.length} onClick={() => { setManyText(textRows.map((r, k) => `${k + 1} | ${toLine(r)}`).join('\n')); setLoaded(true); }}>
                Load existing ({textRows.length})
              </button>
            </div>
            {loaded && <span className="adm-hint">The existing list is loaded. Change, add or delete lines, then press “Save this list”: it replaces the list shown in Existing.</span>}
          </div>
        </div>
      )}
      {page === 'new' ? null : mode === 'text' ? (
        <TextListView
          rows={textRows}
          toLine={toLine}
          fromLines={fromLines}
          onChange={changeText}
          placeholder={'1 | Introduction | https://youtu.be/xxxxxxxxxxx\n2 | Loops | https://www.youtube.com/watch?v=yyyyyyyyyyy | Chapter 2\n3 | https://youtu.be/zzzzzzzzzzz'}
          hint="One lecture on each line: No. | Title | YouTube link | Chapter (the chapter is optional). Your existing lectures are listed here too. Change a line to edit it, write a new line to add one, delete a line to remove it."
        />
      ) : (
        <>
      {rows.length === 0 && <p className="adm-hint adm-vl-empty">No lecture yet. Press “Add lecture”, or paste many at once.</p>}
      {rows.length > 0 && visible.length === 0 && <p className="adm-hint adm-vl-empty">No lecture in this chapter yet. Press “Add lecture”, or choose this chapter in a lecture's list.</p>}
      {visible.map(({ r, i }) => {
        const id = youtubeId(r.url);
        return (
          <div className={`adm-vl-row${drag.rowClass(i)}`} key={i} data-rowidx={i}>
            <div className="adm-vr-side">
              <button type="button" className="adm-vl-btn adm-vr-grip" aria-label="Slide to change the order" title="Slide up or down to change the order" {...drag.grip(i)}>
                <Icon name="grip" size={16} />
              </button>
              <span className="adm-vl-n">{i + 1}</span>
            </div>
            <div className="adm-vl-thumb" aria-hidden="true">
              {id ? <img src={`https://i.ytimg.com/vi/${id}/mqdefault.jpg`} alt="" loading="lazy" /> : <Icon name="video" size={20} />}
            </div>
            <div className="adm-vl-fields">
              <input className="adm-input" placeholder="Lecture title" value={r.title} maxLength={150} onChange={(e) => setRow(i, { title: e.target.value })} aria-label={`Lecture ${i + 1} title`} />
              <input
                className={`adm-input${r.url && !id ? ' is-bad' : ''}`}
                placeholder="YouTube link"
                value={r.url}
                onChange={(e) => setRow(i, { url: e.target.value })}
                aria-label={`Lecture ${i + 1} link`}
              />
              <ChapterSelect ch={ch} value={r.chapter} onPick={(name) => setRow(i, { chapter: name })} label={`Lecture ${i + 1} chapter`} />
            </div>
            <div className="adm-vl-btns">
              <button type="button" className="adm-vl-btn up" onClick={() => move(i, -1)} disabled={visible[0]?.i === i} aria-label="Move up">
                <Icon name="arrow" size={16} />
              </button>
              <button type="button" className="adm-vl-btn down" onClick={() => move(i, 1)} disabled={visible[visible.length - 1]?.i === i} aria-label="Move down">
                <Icon name="arrow" size={16} />
              </button>
              <button type="button" className="adm-vl-btn del" onClick={() => remove(i)} aria-label="Remove lecture">
                <Icon name="trash" size={16} />
              </button>
            </div>
          </div>
        );
      })}

        </>
      )}
      <span className="adm-hint">
        <b>{rows.length}</b> lecture(s). Students see them in this order (grouped by chapter), with the title and the video picture. Use videos that allow playing on other websites
        (“Unlisted” works; “Private” does not).
      </span>
    </div>
  );
}
