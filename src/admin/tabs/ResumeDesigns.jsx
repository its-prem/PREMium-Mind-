/** Resume designs: write one in HTML + CSS, see it with sample details, save or delete it. */
import React, { useEffect, useRef, useState } from 'react';
import { adminGet, adminPost } from '../api';
import { Empty, ErrorBox, Loading, useLoad, useUi } from '../ui';
import { SAMPLE_RESUME, ResumeScaled } from '../../components/ResumeDocument';
import { HtmlResumeFrame } from '../../components/HtmlResume';
import { STARTER_TEMPLATE } from '../../lib/htmlResume';

const BLANK = { id: '', name: '', html: '' };
const ACCENT = '#2563eb';

/** The frame is a fixed A4 page; this box shrinks it to the width there is. */
function Preview({ html }) {
  const box = useRef(null);
  const [scale, setScale] = useState(0.4);
  useEffect(() => {
    const el = box.current;
    const update = () => setScale(el.clientWidth / 794);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={box} className="adm-rd-preview" style={{ height: 1123 * scale }}>
      <div className="adm-rd-page" style={{ transform: `scale(${scale})` }}>
        <HtmlResumeFrame html={html} data={SAMPLE_RESUME} accent={ACCENT} />
      </div>
    </div>
  );
}

export default function ResumeDesigns() {
  const { toast, confirm } = useUi();
  const list = useLoad(() => adminGet('resume_templates.php'));
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(BLANK);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (list.data?.templates) setItems(list.data.templates);
  }, [list.data]);

  const save = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return toast('Write a name.', 'error');
    if (!form.html.trim()) return toast('The HTML box is empty.', 'error');
    setSaving(true);
    try {
      const r = await adminPost('resume_templates.php', { action: 'save', ...form });
      setItems(r.templates);
      setForm((f) => ({ ...f, id: r.id }));
      toast('Design saved');
    } catch (err) {
      toast(err.message, 'error');
    }
    setSaving(false);
  };

  const remove = async (t) => {
    const text = `${t.name}. A product that uses it will show the Modern design instead.`;
    if (!(await confirm({ title: 'Delete this design?', text, confirmText: 'Delete', danger: true }))) return;
    try {
      const r = await adminPost('resume_templates.php', { action: 'delete', id: t.id });
      setItems(r.templates);
      if (form.id === t.id) setForm(BLANK);
      toast('Design deleted');
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const pickFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 100000) return toast('The file is too big (max 100 KB).', 'error');
    const html = await file.text();
    setForm((f) => ({ ...f, html }));
  };

  if (list.loading) return <Loading />;
  if (list.error) return <ErrorBox error={list.error} onRetry={list.reload} />;

  return (
    <>
      <form className="adm-card" onSubmit={save}>
        <div className="adm-section-head">
          <h4>{form.id ? 'Change design' : 'New design'}</h4>
          <span className="adm-hint">HTML and CSS only. Scripts never run.</span>
        </div>
        <div className="adm-rd-grid">
          <div>
            <div className="adm-field">
              <label htmlFor="rd_name">Name</label>
              <input id="rd_name" className="adm-input" maxLength={120} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
            </div>
            <div className="adm-field">
              <label htmlFor="rd_html">HTML + CSS</label>
              <textarea id="rd_html" className="adm-textarea adm-rd-code" spellCheck={false} value={form.html} onChange={(e) => setForm((f) => ({ ...f, html: e.target.value }))} />
              <span className="adm-hint">
                Use {'{{name}} {{title}} {{email}} {{phone}} {{location}} {{link}} {{summary}}'} and the lists {'{{#skills}}, {{#experience}}, {{#education}}, {{#projects}}'}. The example shows all of
                them. The page is one A4 sheet (794 x 1123).
              </span>
            </div>
            <div className="adm-row">
              <button type="submit" className="adm-btn" disabled={saving}>
                {saving ? 'Saving…' : 'Save design'}
              </button>
              <button type="button" className="adm-btn ghost" onClick={() => setForm((f) => ({ ...f, html: STARTER_TEMPLATE }))}>
                Load example
              </button>
              <label className="adm-btn ghost">
                Open .html file
                <input type="file" accept=".html,.htm,text/html" hidden onChange={pickFile} />
              </label>
              {(form.id || form.name || form.html) && (
                <button type="button" className="adm-btn ghost" onClick={() => setForm(BLANK)}>
                  New
                </button>
              )}
            </div>
          </div>
          <div>
            <span className="adm-hint">Preview with sample details</span>
            {form.html.trim() ? <Preview html={form.html} /> : <Empty text="Write or load a design to see it." />}
          </div>
        </div>
      </form>

      <div className="adm-card adm-nb-card">
        <div className="adm-section-head">
          <h4>Your designs ({items.length})</h4>
          <span className="adm-hint">To sell one: Products, category Resume Templates, press its name under “Demo link”.</span>
        </div>
        {!items.length && <Empty text="No design of yours yet." />}
        <div className="adm-rd-list">
          {items.map((t) => (
            <div key={t.id} className="adm-rd-item">
              <Preview html={t.html} />
              <b>{t.name}</b>
              <span className="adm-hint">template:{t.id}</span>
              <div className="adm-row">
                <button type="button" className="adm-btn ghost small" onClick={() => setForm({ ...t })}>
                  Change
                </button>
                <button type="button" className="adm-btn ghost small" onClick={() => remove(t)}>
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="adm-card adm-nb-card">
        <div className="adm-section-head">
          <h4>Built-in designs</h4>
          <span className="adm-hint">Part of the website; they cannot be changed here.</span>
        </div>
        <div className="adm-rd-list">
          {['modern', 'classic', 'compact'].map((t) => (
            <div key={t} className="adm-rd-item">
              <ResumeScaled template={t} data={SAMPLE_RESUME} accent={ACCENT} />
              <b>{t}</b>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
