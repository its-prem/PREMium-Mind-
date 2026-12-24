/** Problem reports from students: open / solved, mark solved, delete. */
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { adminGet, adminPost } from '../api';
import Icon from '../Icon';
import { Avatar, Empty, ErrorBox, Loading, Tabs, fmtDate, useLoad, useUi } from '../ui';
import '../admin-pro.css';

export default function Reports() {
  const { toast, confirm } = useUi();
  const [status, setStatus] = useState('pending');
  const { data, error, loading, reload } = useLoad(() => adminGet('reports.php', { status }), [status]);

  const act = async (id, action, ask) => {
    if (ask && !(await confirm(ask))) return;
    try {
      await adminPost('reports.php', { action, id });
      toast('Done');
      reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  return (
    <>
      <div className="adm-x-tabrow">
        <Tabs
          value={status}
          onChange={setStatus}
          items={[
            ['pending', 'Open', status === 'pending' && data ? data.reports.length : undefined],
            ['resolved', 'Solved', status === 'resolved' && data ? data.reports.length : undefined],
          ]}
        />
      </div>
      {loading && !data ? (
        <Loading />
      ) : error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : data.reports.length === 0 ? (
        <Empty text={status === 'pending' ? 'All caught up – no open reports.' : 'No solved reports.'} />
      ) : (
        <div className="adm-rp-grid">
          {data.reports.map((r) => (
            <article key={r.id} className={`adm-card adm-rp${status === 'pending' ? '' : ' is-done'}`}>
              <div className="adm-rp-top">
                <Avatar name={r.user_name || r.email} />
                <div className="adm-rp-who">
                  <b>{r.user_name || 'Unknown student'}</b>
                  <span>{r.email}</span>
                  {r.user_phone && <span>{r.user_phone}</span>}
                </div>
                <time>{fmtDate(r.created_at)}</time>
              </div>
              <span className="adm-rp-course">
                <Icon name="box" size={14} /> {r.course_title || `Product #${r.course_id}`}
              </span>
              <p className="adm-rp-msg">{r.message}</p>
              <div className="adm-rp-foot">
                {status === 'pending' ? (
                  <button className="adm-btn good small" onClick={() => act(r.id, 'resolve')}>
                    <Icon name="check" size={14} /> Mark solved
                  </button>
                ) : (
                  <button className="adm-btn ghost small" onClick={() => act(r.id, 'reopen')}>
                    Reopen
                  </button>
                )}
                <Link className="adm-btn ghost small" to={`/admin/students?search=${encodeURIComponent(r.email)}`}>
                  <Icon name="users" size={14} /> Student
                </Link>
                {r.screenshot && (
                  <a className="adm-btn ghost small is-icon" href={r.screenshot} target="_blank" rel="noreferrer" title="Photo sent by the student" aria-label="Photo sent by the student">
                    <Icon name="image" size={16} />
                  </a>
                )}
                <button
                  className="adm-btn danger small is-icon"
                  title="Delete"
                  aria-label="Delete this report"
                  onClick={() => act(r.id, 'delete', { title: 'Delete this report?', text: 'It will be removed for good.', danger: true, confirmText: 'Delete' })}
                >
                  <Icon name="trash" size={15} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
