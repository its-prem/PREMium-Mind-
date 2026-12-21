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
  const [bulk, setBulk] = useState('');
  const [bulkOpen, setBulkOpen] = useState(false);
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

  // many at once: one lecture on each line, "Title | link" (or only the link: the title is then "Lecture 5")
  const addBulk = () => {
    const out = [];
    let bad = 0;
    bulk
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .forEach((line) => {
        const cut = line.lastIndexOf('|');
        const title = cut >= 0 ? line.slice(0, cut).trim() : '';
        const link = cut >= 0 ? line.slice(cut + 1).trim() : line;
        if (!youtubeId(link)) {
          bad += 1;
          return;
        }
        out.push({ title: title || `Lecture ${rows.length + out.length + 1}`, url: link, chapter: newChapter });
      });
    if (!out.length) return toast('No valid YouTube link found. Write one lecture on each line: Title | link', 'error');
    onChange([...rows, ...out]);
    setBulk('');
    setBulkOpen(false);
    toast(`${out.length} lecture(s) added${bad ? `, ${bad} line(s) skipped (not a YouTube link)` : ''}.`);
  };

  return (
    <div className="adm-field full adm-vl">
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
      <ChapterBar ch={ch} />
      {rows.length === 0 && <p className="adm-hint adm-vl-empty">No lecture yet. Press “Add lecture”, or paste many at once.</p>}
      {rows.length > 0 && visible.length === 0 && <p className="adm-hint adm-vl-empty">No lecture in this chapter yet. Press “Add lecture”, or choose this chapter in a lecture's list.</p>}
      {visible.map(({ r, i }) => {
        const id = youtubeId(r.url);
        return (
          <div className="adm-vl-row" key={i}>
            <span className="adm-vl-n">{i + 1}</span>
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

      <div className="adm-vl-actions">
        <button type="button" className="adm-btn" onClick={add}>
          <Icon name="plus" size={16} /> Add lecture
        </button>
        <button type="button" className="adm-btn ghost" onClick={() => setBulkOpen((o) => !o)} aria-expanded={bulkOpen}>
          Paste many at once
        </button>
      </div>
      {bulkOpen && (
        <div className="adm-vl-bulk">
          <textarea
            className="adm-textarea"
            rows={6}
            spellCheck={false}
            placeholder={'Introduction | https://youtu.be/xxxxxxxxxxx\nChapter 1 - Basics | https://www.youtube.com/watch?v=xxxxxxxxxxx'}
            value={bulk}
            onChange={(e) => setBulk(e.target.value)}
            aria-label="Lectures, one on each line"
          />
          <button type="button" className="adm-btn" onClick={addBulk}>
            Add these lectures
          </button>
        </div>
      )}
      <span className="adm-hint">
        <b>{rows.length}</b> lecture(s). Students see them in this order (grouped by chapter), with the title and the video picture. Use videos that allow playing on other websites
        (“Unlisted” works; “Private” does not).
      </span>
    </div>
  );
}
