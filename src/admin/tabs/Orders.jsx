/** Payments: summary cards, search, filters, every order, check one with Cashfree, give access by hand. */
import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { adminGet, adminPost } from '../api';
import Icon from '../Icon';
import { initial, timeAgo } from '../lib';
import { Empty, ErrorBox, Loading, fmtDate, money, useLoad, useUi } from '../ui';
import '../admin-pro.css';

const FILTERS = [
  ['ALL', 'All', 'all'],
  ['PAID', 'Paid', 'paid'],
  ['CREATED', 'Not finished', 'created'],
  ['FAILED', 'Failed', 'failed'],
];
const CHIP = { PAID: 'ok', CREATED: 'warn' };
const STATUS = {
  PAID: { label: 'Paid', icon: 'check', cls: 'is-paid', hint: 'Money received. The student already has the product.' },
  CREATED: { label: 'Not finished', icon: 'clock', cls: 'is-open', hint: 'Payment was started but not completed. Check it with Cashfree before you delete it.' },
  FAILED: { label: 'Failed', icon: 'close', cls: 'is-failed', hint: 'Payment failed or was cancelled. No money was taken.' },
};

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
  const copyId = async (id) => {
    try {
      await navigator.clipboard.writeText(id);
      toast('Order id copied');
    } catch {
      toast('Could not copy', 'error');
    }
  };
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
          <div className="adm-x-orders">
            {data.orders.map((o) => {
              const st = STATUS[o.status] || STATUS.FAILED;
              const unpaid = o.status !== 'PAID';
              return (
                <div key={o.order_id} className={`adm-x-ord ${st.cls}`}>
                  <div className="adm-x-ord-top">
                    {o.course_image ? <img className="adm-x-ord-img" src={o.course_image} alt="" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} /> : <span className="adm-x-ord-img" />}
                    <div className="adm-x-ord-prod">
                      <button type="button" className="adm-x-link" onClick={() => navigate(`/admin/courses?edit=${o.course_id}`)} title="Open this product to edit it">
                        {o.course_title || `Product #${o.course_id}`}
                      </button>
                      <div className="adm-x-chips">
                        {o.kind === 'micro' && <span className="adm-chip warn">Micro format</span>}
                        <span className={`adm-chip ${CHIP[o.status] || 'bad'} adm-x-st`}>
                          <Icon name={st.icon} size={12} /> {st.label}
                        </span>
                      </div>
                    </div>
                    <div className="adm-x-ord-amt">
                      <b>{money(o.amount)}</b>
                    </div>
                  </div>

                  <button type="button" className="adm-x-ord-stu" onClick={() => navigate(`/admin/students?manage=${encodeURIComponent(o.user_email)}`)} title="Open this student">
                    <span className="adm-stu-av">{initial(o.user_name, o.user_email)}</span>
                    <span className="adm-x-ord-stu-t">
                      <b>{o.user_name || '—'}</b>
                      <small>{o.user_email}</small>
                    </span>
                    <span className="adm-x-ord-go">
                      <Icon name="arrow" size={16} />
                    </span>
                  </button>

                  <div className="adm-x-ord-meta">
                    <span title="Ordered at">
                      <Icon name="clock" size={13} /> Ordered {fmtDate(o.created_at)} {timeAgo(o.created_at) && <em>· {timeAgo(o.created_at)}</em>}
                    </span>
                    {o.paid_at && (
                      <span title="Money received at">
                        <Icon name="check" size={13} /> Paid {fmtDate(o.paid_at)}
                      </span>
                    )}
                    <button type="button" className="adm-x-copy" title="Copy the order id (to search it in Cashfree)" onClick={() => copyId(o.order_id)}>
                      {o.order_id} <Icon name="copy" size={12} />
                    </button>
                  </div>

                  <p className="adm-x-ord-hint">{st.hint}</p>

                  {unpaid && (
                    <div className="adm-x-ord-actions">
                      <button className="adm-btn small" disabled={!!busy} title="Asks Cashfree what really happened. If the student did pay, access is given automatically." onClick={() => act(o, 'verify')}>
                        {busy === o.order_id + 'verify' ? 'Checking…' : (<><Icon name="search" size={14} /> Check payment</>)}
                      </button>
                      <button
                        className="adm-btn good small"
                        disabled={!!busy}
                        title="Gives the product to the student right now and marks this order PAID (use when you know the money came)."
                        onClick={() =>
                          act(o, 'grant', {
                            title: 'Give access by hand?',
                            text: `${o.user_email} will get the product and this order becomes PAID, even if Cashfree has not confirmed it.`,
                            confirmText: 'Give access',
                          }, 'Access given')
                        }
                      >
                        <Icon name="check" size={14} /> Give access
                      </button>
                      <button
                        className="adm-btn danger small"
                        disabled={!!busy}
                        title="Removes this unpaid order from the list. Nothing is refunded or given."
                        onClick={() => act(o, 'delete', { title: 'Delete this order?', text: 'Only unpaid orders can be deleted.', danger: true, confirmText: 'Delete' }, 'Order deleted')}
                      >
                        <Icon name="trash" size={14} /> Delete
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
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
