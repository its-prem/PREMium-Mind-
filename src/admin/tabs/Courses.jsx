/** Products: add, edit, copy, trash, restore, delete, quick switches. Form fields live in courses/fields.js. */
import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { adminGet, adminPost, openUploadedPdf } from '../api';
import Icon from '../Icon';
import { Empty, ErrorBox, ImageViewer, Loading, Switch, Tabs, Tiles, money, useLoad, useUi } from '../ui';
import '../admin-pro.css';
import CourseForm from './courses/CourseForm';
import { CATEGORIES, FLAGS, normalizeCategory } from './courses/fields';

export default function Courses({ options }) {
  const { toast, confirm } = useUi();
  const { data, error, loading, reload } = useLoad(() => adminGet('courses.php'));
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [view, setView] = useState('live'); // live | trash
  const [form, setForm] = useState(null); // null | {} (new) | course
  const [local, setLocal] = useState({}); // switch values just changed here
  const [busy, setBusy] = useState([]); // switches being saved
  const [pic, setPic] = useState(null); // picture shown big
  const [picked, setPicked] = useState([]); // ids ticked for “Revoke selected”
  const [params, setParams] = useSearchParams();

  // /admin/courses?edit=ID (from Home order, Payments, Students, Dashboard) opens that product's edit form
  const editId = params.get('edit');
  useEffect(() => {
    if (!editId || !data) return;
    const c = data.courses.find((x) => String(x.id) === String(editId));
    if (c) setForm(c);
    else toast('That product was not found.', 'error');
    setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId, data]);

  const rows = useMemo(() => {
    if (!data) return [];
    return data.courses
      .filter((c) => (view === 'trash' ? c.is_deleted == 1 : c.is_deleted != 1))
      .filter((c) => cat === 'all' || normalizeCategory(c.category) === cat)
      .filter((c) => c.title.toLowerCase().includes(q.toLowerCase()));
  }, [data, q, cat, view]);

  const live = data ? data.courses.filter((c) => c.is_deleted != 1) : [];
  const trashed = data ? data.courses.length - live.length : 0;

  const call = async (body, okText) => {
    try {
      await adminPost('courses.php', body);
      if (okText) toast(okText);
      reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const setFlag = async (c, field, value) => {
    const key = `${c.id}:${field}`;
    setLocal((l) => ({ ...l, [key]: value }));
    setBusy((b) => [...b, key]);
    try {
      await adminPost('courses.php', { action: 'flag', id: c.id, field, value: value === true ? 1 : value === false ? 0 : value });
      toast('Saved');
      // the new value stays in `local` (the list is up to date with it); `local` is cleared when the form saves
      setBusy((b) => b.filter((k) => k !== key));
    } catch (e) {
      toast(e.message, 'error');
      setBusy((b) => b.filter((k) => k !== key));
      setLocal((l) => {
        const n = { ...l };
        delete n[key];
        return n;
      });
    }
  };
  const flagValue = (c, field) => {
    const k = `${c.id}:${field}`;
    return k in local ? local[k] : c[field];
  };

  const allPicked = rows.length > 0 && rows.every((c) => picked.includes(c.id));
  const togglePick = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  // take every ticked product away from all students (a history copy is kept on the server)
  const revokeSelected = async () => {
    const total = rows.filter((c) => picked.includes(c.id)).reduce((n, c) => n + Number(c.enrolled_count || 0), 0);
    const ok = await confirm({
      title: `Remove access for ${picked.length} product(s)?`,
      text: `${total} student access record(s) will be removed from all accounts. A history copy is kept.`,
      danger: true,
      confirmText: 'Remove access',
    });
    if (!ok) return;
    let removed = 0;
    try {
      for (const id of picked) {
        const r = await adminPost('courses.php', { action: 'revoke_all', id });
        removed += Number(r.removed || 0);
      }
      toast(`Removed ${removed} access record(s)`);
    } catch (e) {
      toast(e.message, 'error');
    }
    setPicked([]);
    reload();
  };

  const ask = async (opts, body, okText) => {
    if (await confirm(opts)) call(body, okText);
  };

  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;

  return (
    <>
      <Tiles
        items={[
          { icon: 'box', label: 'Live products', value: live.length, tone: 'ok' },
          { icon: 'phone', label: 'Only in the app', value: live.filter((c) => Number(c.app_only) === 1).length, tone: 'ink' },
          { icon: 'users', label: 'Given to students', value: live.reduce((n, c) => n + Number(c.enrolled_count || 0), 0), tone: 'brand' },
          { icon: 'trash', label: 'In the trash', value: trashed, tone: 'warn' },
        ]}
      />

      <div className="adm-toolbar adm-pc-bar">
        <label className="adm-pc-all" title="Select all products of this list">
          <input type="checkbox" checked={allPicked} onChange={() => setPicked(allPicked ? [] : rows.map((c) => c.id))} /> All
        </label>
        <input className="adm-input grow" placeholder="Search products…" aria-label="Search products" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="adm-select" aria-label="Category" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="all">All categories</option>
          {CATEGORIES.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
        <Tabs value={view} onChange={(v) => { setView(v); setPicked([]); }} items={[['live', 'Live', live.length], ['trash', 'Trash', trashed]]} />
        {picked.length > 0 && (
          <button className="adm-btn warn" onClick={revokeSelected}>
            Revoke selected ({picked.length})
          </button>
        )}
        <button className="adm-btn good" onClick={() => setForm({})}>
          <Icon name="plus" size={16} /> Add product
        </button>
      </div>

      {rows.length === 0 ? (
        <Empty text={view === 'trash' ? 'Trash is empty.' : 'No products found.'} />
      ) : (
        <div className="adm-pc-grid">
          {rows.map((c) => {
            const dead = c.is_deleted == 1;
            const n = Number(c.enrolled_count || 0);
            const revoke = () =>
              ask(
                { title: 'Remove from all students?', text: `${n} student(s) will lose this product (a history copy is kept).`, danger: true, confirmText: 'Remove access' },
                { action: 'revoke_all', id: c.id },
                'Access removed'
              );
            return (
              <article key={c.id} className={`adm-pc${dead ? ' is-dead' : ''}${picked.includes(c.id) ? ' is-picked' : ''}`}>
                <div className="adm-pc-top">
                  <button type="button" className="adm-pc-pic" onClick={() => setPic({ src: c.image, title: c.title })} title="View picture">
                    <img src={c.image} alt="" loading="lazy" decoding="async" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
                  </button>
                  <div className="adm-pc-name">
                    <b>{c.title}</b>
                    <small>
                      #{c.id} | place {c.sort_order}
                    </small>
                    <div className="adm-pc-price">
                      {String(c.category).toLowerCase() === 'resume' && Number(c.price) === 0 ? <strong>FREE</strong> : <strong>{money(c.price)}</strong>}
                      {c.old_price > 0 && <s>{money(c.old_price)}</s>}
                    </div>
                  </div>
                  <input type="checkbox" checked={picked.includes(c.id)} onChange={() => togglePick(c.id)} aria-label={`Select ${c.title}`} />
                </div>

                <div className="adm-pc-chips">
                  <span className="adm-chip">{c.category}</span>
                  {c.pdf_file ? (
                    <button type="button" className="adm-chip ok adm-chipbtn" title="Open the PDF" onClick={() => openUploadedPdf(c.pdf_file).catch((e) => toast(e.message, 'error'))}>
                      <Icon name="file" size={12} /> PDF
                    </button>
                  ) : (
                    <span className="adm-chip grey">no PDF</span>
                  )}
                  {c.category === 'videos' && (Number(c.video_count) ? <span className="adm-chip ok">{c.video_count} lectures</span> : <span className="adm-chip bad">no lectures yet</span>)}
                  {c.category === 'important' && (Number(c.has_qa) ? <span className="adm-chip ok">Text</span> : <span className="adm-chip bad">no text yet</span>)}
                  {n > 0 && <span className="adm-chip warn">{n} students</span>}
                </div>

                {!dead && (
                  <div className="adm-pc-flags">
                    {FLAGS.filter((f) => f.inList).map((f) => {
                      const on = flagValue(c, f.name) == 1 || flagValue(c, f.name) === true;
                      return (
                        <div key={f.name} className={`adm-pc-flag${on ? ' on' : ''}`}>
                          <span>{f.listLabel || f.label}</span>
                          <Switch checked={on} disabled={busy.includes(`${c.id}:${f.name}`)} onChange={(v) => setFlag(c, f.name, v)} label={f.listLabel || f.label} />
                        </div>
                      );
                    })}
                    <select className="adm-select" aria-label="Button of the product" value={flagValue(c, 'btn_type') || 'normal'} onChange={(e) => setFlag(c, 'btn_type', e.target.value)}>
                      {(options?.btnTypes || []).map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="adm-pc-foot">
                  {dead ? (
                    <>
                      <button className="adm-btn good small" onClick={() => call({ action: 'restore', id: c.id }, 'Restored')}>
                        Restore
                      </button>
                      {n > 0 && (
                        <button className="adm-btn warn small" onClick={revoke}>
                          Remove access
                        </button>
                      )}
                      <button
                        className="adm-btn danger small"
                        onClick={() =>
                          ask(
                            { title: `Delete “${c.title}” for ever?`, text: 'This cannot be undone.', danger: true, confirmText: 'Delete for ever' },
                            { action: 'delete', id: c.id },
                            'Deleted'
                          )
                        }
                      >
                        Delete
                      </button>
                    </>
                  ) : (
                    <>
                      <button className="adm-btn small" onClick={() => setForm(c)}>
                        <Icon name="edit" size={14} /> Edit
                      </button>
                      <button className="adm-btn ghost small" onClick={() => call({ action: 'duplicate', id: c.id }, 'Copy created')}>
                        <Icon name="copy" size={14} /> Copy
                      </button>
                      {n > 0 && (
                        <button className="adm-btn warn small" onClick={revoke}>
                          Revoke
                        </button>
                      )}
                      <button
                        className="adm-btn danger small is-icon"
                        title="Move to trash"
                        aria-label="Move to trash"
                        onClick={() =>
                          ask(
                            { title: `Move “${c.title}” to trash?`, text: 'It disappears from the website. You can restore it later.', danger: true, confirmText: 'Move to trash' },
                            { action: 'trash', id: c.id },
                            'Moved to trash'
                          )
                        }
                      >
                        <Icon name="trash" size={15} />
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {pic && <ImageViewer src={pic.src} title={pic.title} onClose={() => setPic(null)} />}

      {form && (
        <CourseForm
          course={form.id ? form : null}
          options={options}
          allCourses={data.courses}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null);
            setLocal({});
            reload();
          }}
        />
      )}
    </>
  );
}
