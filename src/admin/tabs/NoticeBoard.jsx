/** Notice board: show / hide it (and the Admit Card page), and write your own notices with a PDF or photo. */
import React, { useEffect, useRef, useState } from 'react';
import { adminGet, adminPost } from '../api';
import Icon from '../Icon';
import { Empty, ErrorBox, Loading, Switch, SectionHead, useLoad, useUi } from '../ui';
import '../admin-pro.css';

const SWITCHES = [
  ['noticeBoard', 'Notice board', 'The JUT Notices card on the home page and the notices page', true],
  ['admitCard', 'Admit card', 'The Admit Card button on the home page and its page', false],
  ['ekalyan', 'eKalyan dashboard', 'Switch on only after eKalyan approves login through its API (ekalyan_config.php on the server)', false],
];
const BLANK = { title: '', text: '', date: '', link: '' };

export default function NoticeBoard() {
  const { toast, confirm } = useUi();
  const settings = useLoad(() => adminGet('site_settings.php'));
  const list = useLoad(() => adminGet('notices.php'));
  const [site, setSite] = useState(null);
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(BLANK);
  const [saving, setSaving] = useState(false);
  const fileInput = useRef(null);

  useEffect(() => {
    if (settings.data?.site) setSite(settings.data.site);
  }, [settings.data]);
  useEffect(() => {
    if (list.data?.items) setItems(list.data.items);
  }, [list.data]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const flip = async (key, label, on) => {
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append(key, on ? '1' : '0');
      const r = await adminPost('site_settings.php', fd);
      setSite(r.site);
      toast(`${label} is ${on ? 'ON' : 'OFF'}`);
    } catch (e) {
      toast(e.message, 'error');
    }
    setSaving(false);
  };

  const add = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return toast('Write a title.', 'error');
    const file = fileInput.current?.files?.[0];
    if (file && file.size > 10 * 1048576) return toast('The file is too big (max 10 MB).', 'error');
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('action', 'add');
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      if (file) fd.append('file', file);
      const r = await adminPost('notices.php', fd);
      setItems(r.items);
      setForm(BLANK);
      if (fileInput.current) fileInput.current.value = '';
      toast('Notice added');
    } catch (err) {
      toast(err.message, 'error');
    }
    setSaving(false);
  };

  const remove = async (n) => {
    if (!(await confirm({ title: 'Delete this notice?', text: n.title, confirmText: 'Delete', danger: true }))) return;
    try {
      const r = await adminPost('notices.php', { action: 'delete', id: n.id });
      setItems(r.items);
      toast('Notice deleted');
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  if (settings.loading || list.loading) return <Loading />;
  if (settings.error) return <ErrorBox error={settings.error} onRetry={settings.reload} />;
  if (list.error) return <ErrorBox error={list.error} onRetry={list.reload} />;

  return (
    <>
      <div className="adm-card">
        <SectionHead icon="eye" title="Show on the website" hint="Visitors see the change within a minute." />
        <div className="adm-flagrows">
          {SWITCHES.map(([key, label, hint, fallback]) => {
            const on = site ? (site[key] === undefined ? fallback : !!site[key]) : fallback;
            return (
              <div key={key} className={`adm-flagrow${on ? ' on' : ''}`}>
                <div>
                  <b>{label}</b>
                  <span className="adm-hint">{hint}</span>
                </div>
                <div className="adm-row adm-nb-switch">
                  <span className={`adm-chip ${on ? 'ok' : 'bad'}`}>{on ? 'On' : 'Off'}</span>
                  <Switch checked={on} disabled={saving} onChange={(v) => flip(key, label, v)} label={label} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <form className="adm-card adm-nb-card" onSubmit={add}>
        <SectionHead icon="edit" title="New notice" hint="Only the title is needed. Add a message, a PDF or photo, or a link if you want." />
        <div className="adm-form-grid">
          <div className="adm-field full">
            <label htmlFor="n_title">Title</label>
            <input id="n_title" className="adm-input" value={form.title} onChange={set('title')} maxLength={200} />
          </div>
          <div className="adm-field full">
            <label htmlFor="n_text">Message</label>
            <textarea id="n_text" className="adm-textarea" rows={3} value={form.text} onChange={set('text')} maxLength={2000} />
          </div>
          <div className="adm-field">
            <label htmlFor="n_date">Date (empty = today)</label>
            <input id="n_date" className="adm-input" type="date" value={form.date} onChange={set('date')} />
          </div>
          <div className="adm-field">
            <label htmlFor="n_link">Link (optional)</label>
            <input id="n_link" className="adm-input" type="url" placeholder="https://" value={form.link} onChange={set('link')} />
          </div>
          <div className="adm-field full">
            <label htmlFor="n_file">PDF or photo (max 10 MB)</label>
            <input id="n_file" ref={fileInput} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" />
          </div>
        </div>
        <button className="adm-btn" type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Add notice'}
        </button>
      </form>

      <div className="adm-card adm-nb-card">
        <SectionHead icon="bell" title={<>Your notices ({items.length})</>} />
        {!items.length && <Empty text="No notice of yours yet." />}
        <div className="adm-flagrows">
          {items.map((n) => (
            <div key={n.id} className="adm-flagrow adm-prow">
              <span className="adm-row-ico"><Icon name={n.file ? (n.file.endsWith('.pdf') ? 'file' : 'image') : 'bell'} size={17} /></span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <b>{n.title}</b>
                <span className="adm-hint">
                  {n.date}
                  {n.file ? ` | ${n.file.endsWith('.pdf') ? 'PDF' : 'Photo'}` : ''}
                  {n.link ? ' | Link' : ''}
                </span>
              </div>
              <button type="button" className="adm-btn danger small" onClick={() => remove(n)}>
                Delete
              </button>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
