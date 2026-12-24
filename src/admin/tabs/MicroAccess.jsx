/** Micro access: who has the micro format of which product, an ON / OFF switch for each, and filters (subject, on/off, search). */
import React, { useEffect, useState } from 'react';
import { adminGet, adminPost } from '../api';
import { Empty, ErrorBox, Loading, Switch, fmtDate, SectionHead, Avatar, Tiles, useLoad, useUi } from '../ui';

export default function MicroAccess() {
  const { toast, confirm } = useUi();
  const [courseId, setCourseId] = useState('');
  const [status, setStatus] = useState('all');
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState('');
  const [giveEmail, setGiveEmail] = useState('');
  const [giveCourse, setGiveCourse] = useState('');
  const { data, error, loading, reload } = useLoad(() => adminGet('micro_access.php', { course_id: courseId, status, search, page }), [courseId, status, search, page]);

  // wait a moment after typing before searching
  useEffect(() => {
    const t = setTimeout(() => {
      setPage(1);
      setSearch(q.trim());
    }, 400);
    return () => clearTimeout(t);
  }, [q]);

  const set = async (email, cid, on, okText) => {
    setBusy(`${email}:${cid}`);
    try {
      await adminPost('micro_access.php', { action: 'set', email, course_id: cid, on: on ? 1 : 0 });
      toast(okText);
      reload();
      return true;
    } catch (e) {
      toast(e.message, 'error');
      return false;
    } finally {
      setBusy('');
    }
  };

  const toggle = async (r, on) => {
    if (!on) {
      const ok = await confirm({
        title: `Switch micro access off for ${r.name || r.email}?`,
        text: `${r.title}: the student will no longer open the micro format. The purchase stays, so you can switch it on again.`,
        confirmText: 'Switch off',
        danger: true,
      });
      if (!ok) return;
    }
    await set(r.email, r.course_id, on, on ? 'Micro access is ON' : 'Micro access is OFF');
  };

  const give = async (e) => {
    e.preventDefault();
    const email = giveEmail.trim().toLowerCase();
    if (!email || !giveCourse) return;
    if (await set(email, Number(giveCourse), true, `${email} now has the micro format`)) setGiveEmail('');
  };

  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (loading && !data) return <Loading />;

  const pages = Math.max(1, Math.ceil(data.total / data.perPage));
  const t = data.totals;
  const show = (v) => {
    setStatus(v);
    setPage(1);
  };

  return (
    <>
      <Tiles
        items={[
          { icon: 'key', label: 'Micro format given', value: t.total, tone: 'ink', on: status === 'all', onClick: () => show('all') },
          { icon: 'check', label: 'Switched on', value: t.on, tone: 'ok', on: status === 'on', onClick: () => show('on') },
          { icon: 'block', label: 'Switched off', value: t.off, tone: 'bad', on: status === 'off', onClick: () => show('off') },
        ]}
      />

      <div className="adm-card">
        <div className="adm-form-grid">
          <div className="adm-field">
            <label htmlFor="ma_sub">Subject / product</label>
            <select
              id="ma_sub"
              className="adm-select"
              value={courseId}
              onChange={(e) => {
                setCourseId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All subjects ({t.total})</option>
              {data.products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.total}
                  {p.off ? `, ${p.off} off` : ''})
                </option>
              ))}
            </select>
          </div>
          <div className="adm-field">
            <label htmlFor="ma_status">Access</label>
            <select
              id="ma_status"
              className="adm-select"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All</option>
              <option value="on">ON only</option>
              <option value="off">OFF only</option>
            </select>
          </div>
          <div className="adm-field full">
            <label htmlFor="ma_q">Search</label>
            <input id="ma_q" className="adm-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or email…" autoComplete="off" />
          </div>
        </div>
      </div>

      <div className="adm-card" style={{ marginTop: 14 }}>
        <SectionHead icon="users" title="Micro format students" hint={<>{data.total} match(es). Switch OFF stops the micro format for that student; the purchase is kept.</>} />
        {!data.rows.length ? (
          <Empty text="Nobody has the micro format here yet." />
        ) : (
          data.rows.map((r) => (
            <div key={`${r.email}:${r.course_id}`} className="adm-tog adm-prow">
              <Avatar name={r.name || r.email} />
              <span style={{ minWidth: 0, flex: 1 }}>
                <b className="adm-ellipsis" style={{ display: 'block' }}>
                  {r.name || r.email}
                </b>
                <span className="adm-muted small adm-lines">
                  {r.name && <span>{r.email}</span>}
                  <span>{r.title}</span>
                  <span>{fmtDate(r.purchased_at)}</span>
                </span>
              </span>
              <span className="adm-row" style={{ flexWrap: 'nowrap', gap: 8 }}>
                <span className={`adm-chip ${r.is_on ? 'ok' : 'bad'}`}>{r.is_on ? 'ON' : 'OFF'}</span>
                <Switch checked={r.is_on} disabled={busy === `${r.email}:${r.course_id}`} label={r.is_on ? 'Switch off' : 'Switch on'} onChange={(on) => toggle(r, on)} />
              </span>
            </div>
          ))
        )}
        <div className="adm-pager">
          <button className="adm-btn ghost small" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            ‹ Prev
          </button>
          <span className="adm-muted">
            Page {page} / {pages}
          </span>
          <button className="adm-btn ghost small" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Next ›
          </button>
        </div>
      </div>

      <form className="adm-card" style={{ marginTop: 14 }} onSubmit={give}>
        <SectionHead icon="key" title="Give micro format by email" hint="For a student who did not pay on the website. It also switches it ON again if it was OFF." />
        <div className="adm-form-grid">
          <div className="adm-field">
            <label htmlFor="ma_email">Student&apos;s email</label>
            <input id="ma_email" type="email" className="adm-input" value={giveEmail} onChange={(e) => setGiveEmail(e.target.value)} placeholder="student@gmail.com" autoComplete="off" required />
          </div>
          <div className="adm-field">
            <label htmlFor="ma_course">Product</label>
            <select id="ma_course" className="adm-select" value={giveCourse} onChange={(e) => setGiveCourse(e.target.value)} required>
              <option value="">Choose…</option>
              {data.choices.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="adm-row end">
          <button type="submit" className="adm-btn" disabled={!!busy || !giveEmail.trim() || !giveCourse}>
            Give access
          </button>
        </div>
      </form>
    </>
  );
}
