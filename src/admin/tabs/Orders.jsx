/** Payments: summary cards, search, filters, every order, check one with Cashfree, give access by hand. */
import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { adminGet, adminPost } from '../api';
import { timeAgo } from '../lib';
import { Empty, ErrorBox, Loading, fmtDate, money, useLoad, useUi } from '../ui';
import '../admin-pro.css';

const FILTERS = [
  ['ALL', 'All', 'all'],
  ['PAID', 'Paid', 'paid'],
  ['CREATED', 'Not finished', 'created'],
  ['FAILED', 'Failed', 'failed'],
];
const CHIP = { PAID: 'ok', CREATED: 'warn' };
const ROW = { PAID: 'is-approved', CREATED: 'is-pending' };

export default function Orders() {
  const { toast, confirm } = useUi();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [status, setStatus] = useState('ALL');
  const [page, setPage] = useState(1);
  const [q, setQ] = useState(params.get('search') || '');
  const [search, setSearch] = useState(params.get('search') || '');
  const [busy, setBusy] = useState('');
  const { data, error, loading, reload } = useLoad(() => adminGet('orders.php', { status, page, search }), [status, page, search]);

  // wait a moment after typing before searching
  useEffect(() => {
    const t = setTimeout(() => {
      setPage(1);
      setSearch(q.trim());
    }, 400);
    return () => clearTimeout(t);
  }, [q]);

  const act = async (o, action, ask, okText) => {
    if (ask && !(await confirm(ask))) return;
    setBusy(o.order_id + action);
    try {
      const r = await adminPost('orders.php', { action, order_id: o.order_id });
      toast(action === 'verify' ? `Cashfree says: ${r.gateway}` : okText || 'Done');
      reload();
    } catch (e) {
      toast(e.message, 'error');
    }
    setBusy('');
  };

  const pages = data ? Math.max(1, Math.ceil(data.total / data.perPage)) : 1;
  const t = data?.totals;
  const pick = (id) => {
    setStatus(id);
    setPage(1);
  };

  return (
    <>
      {t && (
        <div className="adm-x-tiles">
          <div className="adm-x-tile t-ok">
            <small>Total collected</small>
            <b>{money(t.revenue)}</b>
            <em>{t.paid} paid orders</em>
          </div>
          <div className="adm-x-tile t-brand">
            <small>Today</small>
            <b>{money(t.today)}</b>
            <em>{t.todayN} orders today</em>
          </div>
          <button type="button" className="adm-x-tile t-warn" onClick={() => pick('CREATED')}>
            <small>Not finished</small>
            <b>{t.created}</b>
            <em>Tap to check them</em>
          </button>
          <button type="button" className="adm-x-tile t-bad" onClick={() => pick('FAILED')}>
            <small>Failed</small>
            <b>{t.failed}</b>
            <em>Cancelled / failed</em>
          </button>
        </div>
      )}

      <div className="adm-x-bar">
        <div className="adm-stu-search">
          <input className="adm-input" placeholder="Search email, name, order id or product…" value={q} onChange={(e) => setQ(e.target.value)} />
          {q && (
            <button type="button" className="adm-stu-clear" aria-label="Clear search" onClick={() => setQ('')}>
              ×
            </button>
          )}
        </div>
        <button className="adm-btn ghost small" onClick={reload}>
          Refresh
        </button>
      </div>

      <div className="adm-x-tabrow">
        <div className="adm-pay-tabs">
          {FILTERS.map(([id, label, key]) => (
            <button key={id} className={`adm-pay-tab ${status === id ? 'on' : ''}`} onClick={() => pick(id)}>
              {label}
              {t && <span className="adm-pay-cnt">{t[key]}</span>}
            </button>
          ))}
        </div>
      </div>

      {loading && !data ? (
        <Loading />
      ) : error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : data.orders.length === 0 ? (
        <Empty text="No orders here." />
      ) : (
        <>
          <div className="adm-table-wrap adm-pay-stack-wrap">
            <table className="adm-table adm-pay-table adm-pay-stack">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Student</th>
                  <th>Product</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.orders.map((o) => (
                  <tr key={o.order_id} className={ROW[o.status] || 'is-rejected'}>
                    <td data-l="Order">
                      <span className="adm-pay-utr" title={o.order_id}>
                        {o.order_id}
                      </span>
                      <div className="adm-muted small" style={{ marginTop: 4 }}>
                        {fmtDate(o.created_at)} <span className="adm-x-ago">· {timeAgo(o.created_at)}</span>
                      </div>
                    </td>
                    <td data-l="Student">
                      <button type="button" className="adm-x-link" onClick={() => navigate(`/admin/students?search=${encodeURIComponent(o.user_email)}`)}>
                        {o.user_name || '—'}
                      </button>
                      <div className="adm-muted small">{o.user_email}</div>
                    </td>
                    <td data-l="Product">
                      <button type="button" className="adm-x-link" onClick={() => navigate(`/admin/courses?edit=${o.course_id}`)} title="Open this product">
                        {o.course_title || `Product #${o.course_id}`}
                      </button>
                      {o.kind === 'micro' && (
                        <div>
                          <span className="adm-chip warn">Micro format</span>
                        </div>
                      )}
                    </td>
                    <td data-l="Amount">
                      <span className="adm-pay-amt">{money(o.amount)}</span>
                    </td>
                    <td data-l="Status">
                      <span className={`adm-chip ${CHIP[o.status] || 'bad'}`}>{o.status}</span>
                      {o.paid_at && <div className="adm-muted small">{fmtDate(o.paid_at)}</div>}
                    </td>
                    <td>
                      <div className="adm-pay-actions">
                        {o.status !== 'PAID' && (
                          <>
                            <button className="adm-btn small" disabled={!!busy} onClick={() => act(o, 'verify')}>
                              {busy === o.order_id + 'verify' ? 'Checking…' : 'Check payment'}
                            </button>
                            <button
                              className="adm-btn good small"
                              disabled={!!busy}
                              onClick={() =>
                                act(o, 'grant', {
                                  title: 'Give access by hand?',
                                  text: `${o.user_email} will get the product and this order becomes PAID, even if Cashfree has not confirmed it.`,
                                  confirmText: 'Give access',
                                }, 'Access given')
                              }
                            >
                              Give access
                            </button>
                            <button
                              className="adm-btn danger small"
                              disabled={!!busy}
                              onClick={() => act(o, 'delete', { title: 'Delete this order?', text: 'Only unpaid orders can be deleted.', danger: true, confirmText: 'Delete' }, 'Order deleted')}
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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
    </>
  );
}
