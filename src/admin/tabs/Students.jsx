/** Students: summary, search, filters, give / take products with one switch, micro ON/OFF, verify, delete. */
import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { adminGet, adminPost } from '../api';
import Icon from '../Icon';
import { initial } from '../lib';
import { Empty, ErrorBox, Loading, Modal, Switch, fmtDate, useLoad, useUi } from '../ui';
import { ActivityPanel, SeenLine, ago, deviceName } from './students/activity';
import '../admin-pro.css';

const FILTERS = [
  ['all', 'All'],
  ['verified', 'Verified'],
  ['pending', 'Pending'],
  ['blocked', 'Blocked'],
  ['micro', 'Has micro'],
];
const passes = (s, f) =>
  f === 'all' ||
  (f === 'verified' && s.is_active == 1) ||
  (f === 'pending' && s.is_active != 1) ||
  (f === 'blocked' && Number(s.is_blocked) === 1) ||
  (f === 'micro' && (s.micro || []).length > 0);

export default function Students() {
  const { toast, confirm } = useUi();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const manage = (params.get('manage') || '').toLowerCase(); // /admin/students?manage=email opens that student's Manage popup
  const [q, setQ] = useState(params.get('search') || params.get('manage') || '');
  const [search, setSearch] = useState(params.get('search') || params.get('manage') || '');
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState('all');
  const [open, setOpen] = useState(null); // student whose access popup is open
  const [online, setOnline] = useState(null); // the "online now" list (null = closed)
  const { data, error, loading, reload } = useLoad(() => adminGet('students.php', { search, page }), [search, page]);

  useEffect(() => {
    if (!manage || !data) return;
    const s = data.students.find((x) => String(x.email).toLowerCase() === manage);
    if (s) setOpen(s);
    else toast('That student was not found.', 'error');
    setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manage, data]);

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

  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      toast('Email copied');
    } catch {
      toast('Could not copy', 'error');
    }
  };

  const showOnline = async () => {
    try {
      const r = await adminGet('students.php', { online: 1 });
      setOnline(r.online);
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const pages = data ? Math.max(1, Math.ceil(data.total / data.perPage)) : 1;
  const sm = data?.summary;
  const list = data ? data.students.filter((s) => passes(s, filter)) : [];

  return (
    <>
      {data && (
        <div className="adm-x-tiles">
          <button type="button" className="adm-x-tile t-ink" onClick={() => setFilter('all')}>
            <small>Students</small>
            <b>{sm ? sm.all : data.total}</b>
            <em>all accounts</em>
          </button>
          <button type="button" className="adm-x-tile t-ok" onClick={() => setFilter('verified')}>
            <small>Verified</small>
            <b>{sm ? sm.verified : '–'}</b>
            <em>can log in</em>
          </button>
          <button type="button" className="adm-x-tile t-warn" onClick={() => setFilter('pending')}>
            <small>Pending</small>
            <b>{sm ? sm.pending : '–'}</b>
            <em>not verified yet</em>
          </button>
          <button type="button" className="adm-x-tile t-brand" onClick={() => setFilter('micro')}>
            <small>With micro</small>
            <b>{sm ? sm.micro : '–'}</b>
            <em>bought micro format</em>
          </button>
        </div>
      )}

      <div className="adm-stu-bar">
        <div className="adm-stu-search">
          <input className="adm-input" placeholder="Search by name or email…" value={q} onChange={(e) => setQ(e.target.value)} />
          {q && (
            <button type="button" className="adm-stu-clear" aria-label="Clear search" onClick={() => setQ('')}>
              ×
            </button>
          )}
        </div>
        <div className="adm-stu-bar-right">
          {data && <span className="adm-stu-total">{data.total} found</span>}
          {data && (
            <button type="button" className="adm-stu-online-btn" onClick={showOnline}>
              <span className="adm-stu-ping" /> {data.onlineNow || 0} online now
            </button>
          )}
        </div>
      </div>

      <div className="adm-x-tabrow">
        <div className="adm-pay-tabs">
          {FILTERS.map(([id, label]) => (
            <button key={id} className={`adm-pay-tab ${filter === id ? 'on' : ''}`} onClick={() => setFilter(id)}>
              {label}
              {data && <span className="adm-pay-cnt">{data.students.filter((s) => passes(s, id)).length}</span>}
            </button>
          ))}
        </div>
      </div>

      {loading && !data ? (
        <Loading />
      ) : error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : list.length === 0 ? (
        <Empty text={data.students.length ? 'No student matches this filter on this page.' : 'No students found.'} />
      ) : (
        <>
          <div className="adm-cards">
            {list.map((s) => (
              <div key={s.id} className="adm-card adm-stu-card">
                <div className="adm-stu-head">
                  <div className="adm-stu-id">
                    <span className="adm-stu-av">{initial(s.name, s.email)}</span>
                    <div style={{ minWidth: 0 }}>
                      <b className="adm-stu-name adm-ellipsis">{s.name || '—'}</b>
                      <span className="adm-stu-mail adm-ellipsis">{s.email}</span>
                    </div>
                  </div>
                  {Number(s.is_blocked) === 1 ? <span className="adm-chip bad">Blocked</span> : <span className={`adm-chip ${s.is_active == 1 ? 'ok' : 'warn'}`}>{s.is_active == 1 ? 'Verified' : 'Pending'}</span>}
                </div>
                <div className="adm-stu-meta">
                  {s.phone && (
                    <span>
                      <Icon name="phone" size={13} /> {s.phone}
                    </span>
                  )}
                  <span>Joined: {s.created_at ? fmtDate(s.created_at) : 'Google sign-in'}</span>
                </div>
                <div className="adm-stu-seen">
                  <SeenLine s={s} />
                  {Number(s.ip_count) >= 5 && <span className="adm-chip warn">{s.ip_count} providers</span>}
                </div>
                <div className="adm-x-chips">
                  <span className="adm-chip grey">{s.enrolled.length} product(s)</span>
                  {(s.micro || []).length > 0 && (
                    <span className="adm-chip ok">
                      {(s.micro || []).filter((m) => m.is_on).length} micro ON
                    </span>
                  )}
                  {(s.micro || []).some((m) => !m.is_on) && <span className="adm-chip bad">{s.micro.filter((m) => !m.is_on).length} micro OFF</span>}
                </div>
                <div className="adm-stu-foot">
                  <div className="adm-x-foot-actions">
                    <button type="button" className="adm-x-iconbtn" title="Copy email" aria-label="Copy email" onClick={() => copy(s.email)}>
                      <Icon name="copy" size={15} />
                    </button>
                    <button type="button" className="adm-x-iconbtn" title="Payments of this student" aria-label="Payments of this student" onClick={() => navigate(`/admin/orders?search=${encodeURIComponent(s.email)}`)}>
                      <Icon name="rupee" size={15} />
                    </button>
                  </div>
                  <button className="adm-btn small" onClick={() => setOpen(s)}>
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
              <div key={o.email} className="adm-tog">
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
          onCopy={copy}
          onPayments={() => navigate(`/admin/orders?search=${encodeURIComponent(open.email)}`)}
          onOpenProduct={(id) => navigate(`/admin/courses?edit=${id}`)}
          toast={toast}
          confirm={confirm}
          onChanged={reload}
        />
      )}
    </>
  );
}

const PF = [
  ['all', 'All'],
  ['owned', 'Owned'],
  ['micro', 'Micro'],
  ['not', 'Not owned'],
];

function AccessModal({ student, courses, onClose, onToggle, onVerify, onDelete, onProfile, onMicro, onCopy, onPayments, onOpenProduct, toast, confirm, onChanged }) {
  const [filter, setFilter] = useState('');
  const [pf, setPf] = useState('all');
  const [pName, setPName] = useState(student.name || '');
  const [pPhone, setPPhone] = useState(student.phone || '');
  const owned = new Set(student.enrolled);
  const microBy = new Map((student.micro || []).map((m) => [Number(m.course_id), m]));
  const microOn = (student.micro || []).filter((m) => m.is_on).length;
  const microOff = (student.micro || []).length - microOn;
  const shown = courses
    .filter((c) => c.title.toLowerCase().includes(filter.toLowerCase()))
    .filter((c) => {
      const id = Number(c.id);
      return pf === 'all' || (pf === 'owned' && owned.has(id)) || (pf === 'micro' && microBy.has(id)) || (pf === 'not' && !owned.has(id));
    });
  return (
    <Modal title="Student" onClose={onClose}>
      <div className="adm-stu-modal">
        <div className="adm-x-profile">
          <span className="adm-stu-av">{initial(student.name, student.email)}</span>
          <div className="adm-x-profile-main">
            <b>{student.name || '—'}</b>
            <span>{student.email}</span>
            <span>
              {student.phone ? `Phone ${student.phone} · ` : ''}
              {student.created_at ? `Joined ${fmtDate(student.created_at)}` : 'Google sign-in'}
            </span>
          </div>
          <div className="adm-x-foot-actions">
            <button type="button" className="adm-x-iconbtn" title="Copy email" aria-label="Copy email" onClick={() => onCopy(student.email)}>
              <Icon name="copy" size={15} />
            </button>
            <button type="button" className="adm-x-iconbtn" title="Payments of this student" aria-label="Payments of this student" onClick={onPayments}>
              <Icon name="rupee" size={15} />
            </button>
          </div>
        </div>

        <div className="adm-x-minis">
          <div className="adm-x-mini">
            <b>{student.enrolled.length}</b>
            <small>Products</small>
          </div>
          <div className="adm-x-mini">
            <b>{microOn}</b>
            <small>Micro ON</small>
          </div>
          <div className="adm-x-mini">
            <b>{microOff}</b>
            <small>Micro OFF</small>
          </div>
        </div>

        <div className="adm-tog">
          <span>
            Verified account{' '}
            {Number(student.is_blocked) === 1 && <span className="adm-chip bad">Blocked</span>}
          </span>
          <Switch checked={student.is_active == 1} onChange={onVerify} />
        </div>

        <div className="adm-x-section">Name and phone</div>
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
        <div className="adm-row end" style={{ marginTop: 0 }}>
          <button className="adm-btn" onClick={() => onProfile(pName, pPhone)}>
            Save name &amp; phone
          </button>
        </div>

        <ActivityPanel student={student} toast={toast} confirm={confirm} onChanged={onChanged} />

        <div className="adm-x-section">Products and micro access</div>
        <input className="adm-input" placeholder="Find a product…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <div className="adm-pay-tabs" style={{ alignSelf: 'flex-start', maxWidth: '100%' }}>
          {PF.map(([id, label]) => (
            <button key={id} className={`adm-pay-tab ${pf === id ? 'on' : ''}`} onClick={() => setPf(id)}>
              {label}
            </button>
          ))}
        </div>
        <div className="adm-stu-list" style={{ marginTop: 0 }}>
          {shown.length === 0 && <div className="adm-muted small">Nothing here.</div>}
          {shown.map((c) => {
            const m = microBy.get(Number(c.id)); // this student's micro format of the product (if bought)
            return (
              <div key={c.id} className="adm-stu-course">
                <span className="adm-stu-course-info">
                  <button type="button" className="adm-x-link" style={{ fontWeight: 600 }} title="Open this product" onClick={() => onOpenProduct(c.id)}>
                    {c.title}
                  </button>
                  <span className="adm-chip grey">{c.category}</span>
                  {m && <span className={`adm-chip ${m.is_on ? 'ok' : 'bad'}`}>Micro {m.is_on ? 'ON' : 'OFF'}</span>}
                </span>
                <span className="adm-stu-switches">
                  {c.category === 'important' && (
                    <label className="adm-stu-sw" title={m ? (m.is_on ? 'Micro format: switch off' : 'Micro format: switch on') : 'Give the micro format'}>
                      Micro
                      <Switch checked={!!m?.is_on} label="Micro format" onChange={(on) => onMicro(Number(c.id), on)} />
                    </label>
                  )}
                  <span className="adm-stu-sw">
                    Course
                    <Switch checked={owned.has(Number(c.id))} onChange={(on) => onToggle(Number(c.id), on)} />
                  </span>
                </span>
              </div>
            );
          })}
        </div>

        <div className="adm-stu-danger">
          <span>Deleting removes the account and all access for good.</span>
          <button className="adm-btn danger" onClick={onDelete}>
            Delete student
          </button>
        </div>
      </div>
    </Modal>
  );
}
