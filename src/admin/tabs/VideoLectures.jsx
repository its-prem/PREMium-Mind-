/**
 * Video lectures: every Paid Course as a card. Open one to manage its lectures (add one by one, many at once or a whole
 * YouTube playlist), its lecture notes and its books (Google Drive PDF links, read in our own reader), then Save.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { adminGet, adminPost } from '../api';
import Icon from '../Icon';
import { Empty, ErrorBox, Loading, useLoad, useUi } from '../ui';
import VideoLecturesEditor, { checkRows, lecturesPayload, toRows } from './courses/VideoLecturesEditor';
import VideoResourcesEditor, { checkResources, resourcesPayload } from './courses/VideoResourcesEditor';
import '../admin-pro.css';

const countKind = (list, kind) => (Array.isArray(list) ? list : []).filter((r) => (kind === 'book') === (r.type === 'book')).length;

export default function VideoLectures() {
  const { toast } = useUi();
  const { data, error, loading, reload } = useLoad(() => adminGet('courses.php'));
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState(null);
  const [tab, setTab] = useState('lectures');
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
    setTab('lectures');
    setDirty(false);
  }, [openId]); // eslint-disable-line react-hooks/exhaustive-deps

  // after a save the server list is the truth (a Drive link becomes a saved PDF)
  useEffect(() => {
    if (!current || dirty) return;
    setLectures(toRows(current.video_lectures));
    setResources(Array.isArray(current.video_resources) ? current.video_resources : []);
    setDirty(false);
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  const back = () => {
    if (dirty && !window.confirm('You have changes that are not saved. Leave without saving?')) return;
    setOpenId(null);
    setDirty(false);
  };

  const save = async () => {
    const p = checkRows(lectures) || checkResources(resources);
    if (p) return toast(p, 'error');
    setSaving(true);
    try {
      await adminPost('courses.php', {
        action: 'save_video',
        id: current.id,
        video_lectures: JSON.stringify(lecturesPayload(lectures)),
        video_resources: JSON.stringify(resourcesPayload(resources)),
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

  // ---------- one course ----------
  if (current) {
    const tabs = [
      { id: 'lectures', label: 'Lectures', icon: 'video', n: lectures.length },
      { id: 'notes', label: 'Lecture notes', icon: 'sheet', n: countKind(resources, 'notes') },
      { id: 'book', label: 'Books', icon: 'book', n: countKind(resources, 'book') },
    ];
    return (
      <div className="adm-vp-edit">
        <header className="adm-vp-head">
          <button type="button" className="adm-btn ghost" onClick={back}>
            <Icon name="arrow" size={16} className="adm-vp-backico" /> All paid courses
          </button>
          <div className="adm-vp-title">
            <h2>{current.title}</h2>
            <span className="adm-hint">Students see these on their course page, in three tabs.</span>
          </div>
          <button type="button" className="adm-btn" onClick={save} disabled={saving || !dirty}>
            <Icon name="check" size={16} /> {saving ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}
          </button>
        </header>

        <nav className="adm-vp-tabs" role="tablist">
          {tabs.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`adm-vp-tab${tab === t.id ? ' is-on' : ''}`} onClick={() => setTab(t.id)}>
              <Icon name={t.icon} size={16} /> {t.label} <b>{t.n}</b>
            </button>
          ))}
        </nav>

        {tab === 'lectures' && (
          <VideoLecturesEditor
            lectures={lectures}
            onChange={(rows) => {
              setLectures(rows);
              setDirty(true);
            }}
            toast={toast}
          />
        )}
        {tab !== 'lectures' && (
          <>
            <p className="adm-hint">
              Paste the Google Drive link of the PDF (Share, “Anyone with the link”). Students read it inside our own viewer, without a download button, and never
              go to Drive.
            </p>
            <VideoResourcesEditor
              key={tab}
              kind={tab}
              toast={toast}
              items={resources}
              onChange={(rows) => {
                setResources(rows);
                setDirty(true);
              }}
            />
          </>
        )}
      </div>
    );
  }

  // ---------- all video courses as cards ----------
  return (
    <div className="adm-vp-all">
      <div className="adm-toolbar">
        <input className="adm-input grow" placeholder="Search paid courses…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search video courses" />
        <span className="adm-hint">{courses.length} paid course(s)</span>
      </div>
      {courses.length === 0 ? (
        <Empty text="No Paid Course yet. Add one in Products: choose the category “Paid Courses”." />
      ) : shown.length === 0 ? (
        <Empty text="No paid course matches your search." />
      ) : (
        <div className="adm-vp-grid">
          {shown.map((c) => (
            <button key={c.id} type="button" className="adm-vp-card" onClick={() => setOpenId(c.id)}>
              <span className="adm-vp-pic">
                <img src={c.image || '/small-logo.png?v=2'} alt="" loading="lazy" onError={(e) => (e.currentTarget.src = '/small-logo.png?v=2')} />
              </span>
              <span className="adm-vp-body">
                <b>{c.title}</b>
                <span className="adm-vp-chips">
                  <span className={`adm-chip${Number(c.video_count) ? ' ok' : ' bad'}`}>{Number(c.video_count) || 0} lectures</span>
                  <span className="adm-chip grey">{countKind(c.video_resources, 'notes')} notes</span>
                  <span className="adm-chip grey">{countKind(c.video_resources, 'book')} books</span>
                </span>
                <span className="adm-vp-manage">
                  <Icon name="edit" size={14} /> Manage
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
