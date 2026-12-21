/**
 * Video lectures: one page to manage the lectures, notes and books of every Video Course.
 * Pick a course, add lectures (one by one, many at once, or a whole YouTube playlist), reorder, remove, then Save.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { adminGet, adminPost } from '../api';
import Icon from '../Icon';
import { Empty, ErrorBox, Loading, useLoad, useUi } from '../ui';
import VideoLecturesEditor, { checkRows, toRows } from './courses/VideoLecturesEditor';
import VideoResourcesEditor, { checkResources } from './courses/VideoResourcesEditor';
import '../admin-pro.css';

export default function VideoLectures() {
  const { toast } = useUi();
  const { data, error, loading, reload } = useLoad(() => adminGet('courses.php'));
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState(null);
  const [lectures, setLectures] = useState([]);
  const [resources, setResources] = useState([]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const courses = useMemo(() => (data ? data.courses.filter((c) => String(c.category).toLowerCase() === 'videos' && c.is_deleted != 1) : []), [data]);
  const shown = courses.filter((c) => !q.trim() || String(c.title).toLowerCase().includes(q.trim().toLowerCase()));
  const current = courses.find((c) => String(c.id) === String(openId)) || null;

  // load the chosen course into the editors
  useEffect(() => {
    if (!current) return;
    setLectures(toRows(current.video_lectures));
    setResources(Array.isArray(current.video_resources) ? current.video_resources : []);
    setDirty(false);
  }, [openId]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (id) => {
    if (dirty && !window.confirm('You have changes that are not saved. Leave without saving?')) return;
    setOpenId(id);
  };

  const save = async () => {
    const p = checkRows(lectures) || checkResources(resources);
    if (p) return toast(p, 'error');
    setSaving(true);
    try {
      await adminPost('courses.php', {
        action: 'save_video',
        id: current.id,
        video_lectures: JSON.stringify(lectures.map((r) => ({ title: r.title.trim(), url: r.url.trim() }))),
        video_resources: JSON.stringify(resources.map((r) => ({ title: String(r.title || '').trim(), url: String(r.url || '').trim(), type: r.type === 'book' ? 'book' : 'notes' }))),
      });
      toast('Saved.');
      setDirty(false);
      reload();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;

  return (
    <div className="adm-vp">
      <aside className="adm-vp-side">
        <input className="adm-input" placeholder="Search video courses…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search video courses" />
        {courses.length === 0 ? (
          <Empty text="No Video Course yet. Add one in Products: choose the category “Video Courses”." />
        ) : (
          <ul className="adm-vp-list">
            {shown.map((c) => (
              <li key={c.id}>
                <button type="button" className={`adm-vp-item${String(c.id) === String(openId) ? ' is-on' : ''}`} onClick={() => choose(c.id)}>
                  <b>{c.title}</b>
                  <span>
                    {Number(c.video_count) || 0} lectures
                    {Array.isArray(c.video_resources) && c.video_resources.length ? ` · ${c.video_resources.length} notes/books` : ''}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>

      <section className="adm-vp-main">
        {!current ? (
          <Empty text="Choose a Video Course on the left." />
        ) : (
          <>
            <header className="adm-vp-head">
              <div>
                <h2>{current.title}</h2>
                <span className="adm-hint">{lectures.length} lecture(s)</span>
              </div>
              <button type="button" className="adm-btn" onClick={save} disabled={saving || !dirty}>
                <Icon name="check" size={16} /> {saving ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}
              </button>
            </header>
            <h3 className="adm-vp-sub">Lectures</h3>
            <VideoLecturesEditor
              lectures={lectures}
              onChange={(rows) => {
                setLectures(rows);
                setDirty(true);
              }}
              toast={toast}
            />
            <h3 className="adm-vp-sub">Lecture notes and books</h3>
            <VideoResourcesEditor
              items={resources}
              onChange={(rows) => {
                setResources(rows);
                setDirty(true);
              }}
            />
          </>
        )}
      </section>
    </div>
  );
}
