/** Students: search, give / take products with one switch, verify, delete. */
import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { adminGet, adminPost } from '../api';
import { Empty, ErrorBox, Loading, Modal, Switch, fmtDate, useLoad, useUi } from '../ui';
import './students/students.css';
import { ActivityPanel, SeenLine, ago, deviceName } from './students/activity';

export default function Students() {
  const { toast, confirm } = useUi();
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('search') || '');
  const [search, setSearch] = useState(params.get('search') || '');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(null); // student whose access popup is open
  const [online, setOnline] = useState(null); // the "online now" list (null = closed)
  const { data, error, loading, reload } = useLoad(() => adminGet('students.php', { search, page }), [search, page]);

  // wait a moment after typing before searching
  useEffect(() => {
    const t = setTimeout(() => {
      setPage(1);
      setSearch(q.trim());
    }, 400);
    return () => clearTimeout(t);
  }, [q]);

  const run = async (body, okText) => {
    try {
      await adminPost('students.php', body);
      if (okText) toast(okText);
      return true;
    } catch (e) {
      toast(e.message, 'error');
      return false;
    }
  };

  const del = async (s) => {
    const ok = await confirm({
      title: `Delete ${s.name || s.email}?`,
      text: 'The account and all their product access will be removed for good.',
      danger: true,
      confirmText: 'Delete student',
    });
    if (ok && (await run({ action: 'delete', email: s.email }, 'Student deleted'))) {
      setOpen(null);
      reload();
    }
  };

  const pages = data ? Math.max(1, Math.ceil(data.total / data.perPage)) : 1;

  return (
    <div className="st-page">
      <div className="st-header">
        <div className="st-search-wrap">
          <input className="adm-input" placeholder="Search by name or email…" value={q} onChange={(e) => setQ(e.target.value)} />
          {q && (
            <button type="button" className="st-clear-btn" aria-label="Clear search" onClick={() => setQ('')}>
              ×
            </button>
          )}
        </div>
        <div className="st-header-right">
          {data && <span className="st-count-pill">{data.total} students</span>}
          {data && (
            <button
              type="button"
              className="st-online-btn"
              onClick={async () => {
                try {
                  const r = await adminGet('students.php', { online: 1 });
                  setOnline(r.online);
                } catch (e) {
                  toast(e.message, 'error');
                }
              }}
            >
              <span className="st-dot" /> {data.onlineNow || 0} online now
            </button>
          )}
        </div>
      </div>

      {loading && !data ? (
        <Loading />
      ) : error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : data.students.length === 0 ? (
        <Empty text="No students found." />
      ) : (
        <>
          <div className="adm-cards">
            {data.students.map((s) => (
              <div key={s.id} className="st-card">
                <div className="st-card-head">
                  <div className="st-user-info">
                    <span className="st-avatar">{(s.name || s.email || '?').charAt(0).toUpperCase()}</span>
                    <div style={{ minWidth: 0 }}>
                      <b className="st-name adm-ellipsis">{s.name || '—'}</b>
                      <span className="st-email">{s.email}</span>
                    </div>
                  </div>
                  {Number(s.is_blocked) === 1 ? <span className="adm-chip bad">Blocked</span> : <span className={`adm-chip ${s.is_active == 1 ? 'ok' : 'warn'}`}>{s.is_active == 1 ? 'Verified' : 'Pending'}</span>}
                </div>
                <div className="st-meta">
                  {s.phone && <span>📞 {s.phone}</span>}
                  <span>Joined: {s.created_at ? fmtDate(s.created_at) : 'Google sign-in'}</span>
                </div>
                <div className="st-seen-row">
                  <SeenLine s={s} />
                  {Number(s.ip_count) >= 3 && <span className="adm-chip warn">{s.ip_count} addresses</span>}
                </div>
                <div className="st-card-foot">
                  <span className="st-owns">
                    Owns <b>{s.enrolled.length}</b> product(s)
                    {(s.micro || []).length > 0 && (
                      <>
                        {' '}
                        · Micro <b>{s.micro.length}</b>
                      </>
                    )}
                  </span>
                  <button className="adm-btn small st-manage-btn" onClick={() => setOpen(s)}>
                    Manage
                  </button>
                </div>
              </div>
            ))}
          </div>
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
        </>
      )}

      {online && (
        <Modal title={`Online now (${online.length})`} onClose={() => setOnline(null)}>
          {!online.length ? (
            <Empty text="Nobody was online in the last 5 minutes." />
          ) : (
            online.map((o) => (
              <div key={o.email} className="st-online-row">
                <span style={{ minWidth: 0 }}>
                  <b className="adm-ellipsis" style={{ display: 'block' }}>{o.name || o.email}</b>
                  <span className="adm-muted small">
                    {o.name ? `${o.email} · ` : ''}
                    {ago(o.seen_ago)} · {deviceName(o.last_ua)} · {o.last_ip}
                  </span>
                </span>
                <button
                  type="button"
                  className="adm-btn ghost small"
                  onClick={() => {
                    setOnline(null);
                    setQ(o.email);
                  }}
                >
                  Open
                </button>
              </div>
            ))
          )}
        </Modal>
      )}

      {open && (
        <AccessModal
          student={data.students.find((x) => x.id === open.id) || open}
          courses={data.courses}
          onClose={() => setOpen(null)}
          onToggle={async (cid, on) => {
            const ok = await run({ action: on ? 'grant' : 'revoke', email: open.email, course_id: cid }, on ? 'Access given' : 'Access removed');
            if (ok) reload();
          }}
          onVerify={async (v) => {
            if (await run({ action: 'verify', email: open.email, value: v ? 1 : 0 }, 'Saved')) reload();
          }}
          onMicro={async (cid, on) => {
            try {
              await adminPost('micro_access.php', { action: 'set', email: open.email, course_id: cid, on: on ? 1 : 0 });
              toast(on ? 'Micro access is ON' : 'Micro access is OFF');
              reload();
            } catch (e) {
              toast(e.message, 'error');
            }
          }}
          onDelete={() => del(open)}
          onProfile={async (name, phone) => {
            if (await run({ action: 'profile', email: open.email, name, phone }, 'Details saved')) reload();
          }}
          toast={toast}
          confirm={confirm}
          onChanged={reload}
        />
      )}
    </div>
  );
}

function AccessModal({ student, courses, onClose, onToggle, onVerify, onDelete, onProfile, onMicro, toast, confirm, onChanged }) {
  const [filter, setFilter] = useState('');
  const [pName, setPName] = useState(student.name || '');
  const [pPhone, setPPhone] = useState(student.phone || '');
  const owned = new Set(student.enrolled);
  const microBy = new Map((student.micro || []).map((m) => [Number(m.course_id), m]));
  const shown = courses.filter((c) => c.title.toLowerCase().includes(filter.toLowerCase()));
  return (
    <Modal title={student.name || student.email} onClose={onClose}>
      <div className="st-modal-body">
        <div className="st-modal-sub">{student.email}</div>
        <div className="st-section">
          <div className="adm-tog">
            <span>Verified account</span>
            <Switch checked={student.is_active == 1} onChange={onVerify} />
          </div>
          <div className="adm-form-grid">
            <div className="adm-field">
              <label htmlFor="st_name">Name</label>
              <input id="st_name" className="adm-input" value={pName} onChange={(e) => setPName(e.target.value)} maxLength={80} />
            </div>
            <div className="adm-field">
              <label htmlFor="st_phone">Phone (10 digits)</label>
              <input id="st_phone" className="adm-input" value={pPhone} onChange={(e) => setPPhone(e.target.value)} inputMode="numeric" placeholder="98XXXXXXXX" />
            </div>
          </div>
          <div className="adm-row end">
            <button className="adm-btn" onClick={() => onProfile(pName, pPhone)}>
              Save name &amp; phone
            </button>
          </div>
        </div>
        <ActivityPanel student={student} toast={toast} confirm={confirm} onChanged={onChanged} />
        <div className="st-section">
          <div className="st-section-title">Products &amp; micro access</div>
          <input className="adm-input" placeholder="Find a product…" value={filter} onChange={(e) => setFilter(e.target.value)} />
          <div className="st-course-list">
            {shown.map((c) => {
              const m = microBy.get(Number(c.id)); // this student's micro format of the product (if bought)
              return (
                <div key={c.id} className="st-course-row">
                  <span className="st-course-info">
                    {c.title} <span className="adm-chip grey">{c.category}</span>
                    {m && <span className={`adm-chip ${m.is_on ? 'ok' : 'bad'}`}>Micro {m.is_on ? 'ON' : 'OFF'}</span>}
                  </span>
                  <span className="st-switches">
                    {c.category === 'important' && (
                      <label className="st-switch-label" title={m ? (m.is_on ? 'Micro format: switch off' : 'Micro format: switch on') : 'Give the micro format'}>
                        Micro
                        <Switch checked={!!m?.is_on} label="Micro format" onChange={(on) => onMicro(Number(c.id), on)} />
                      </label>
                    )}
                    <span className="st-switch-label">
                      Course
                      <Switch checked={owned.has(Number(c.id))} onChange={(on) => onToggle(Number(c.id), on)} />
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
        <div className="st-danger-zone">
          <button className="adm-btn danger" onClick={onDelete}>
            Delete student
          </button>
        </div>
      </div>
    </Modal>
  );
}
