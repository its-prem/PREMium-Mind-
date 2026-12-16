import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { adminPost } from '../api';
import Icon from '../Icon';
import { initial, timeAgo } from '../lib';
import { ErrorBox, Loading, fmtDate, money, useLoad } from '../ui';
import '../admin-pro.css';

// Add a number card: add a line here AND the same key in server/admin/dashboard.php ($stats).
// `to` = the tab that opens when the card is tapped.
const STAT_CARDS = [
  { key: 'revenueToday', label: 'Sales today', format: money, icon: 'rupee', tone: 'green', to: '/admin/orders', delta: true },
  { key: 'revenue', label: 'Total sales', format: money, icon: 'trend', tone: 'indigo', to: '/admin/orders' },
  { key: 'revenue7', label: 'Last 7 days', format: money, icon: 'trend', tone: 'green', to: '/admin/orders' },
  { key: 'ordersToday', label: 'Orders today', icon: 'bag', tone: 'blue', to: '/admin/orders' },
  { key: 'paidOrders', label: 'Paid orders', icon: 'bag', tone: 'blue', to: '/admin/orders' },
  { key: 'students', label: 'Students', icon: 'users', tone: 'violet', to: '/admin/students' },
  { key: 'newStudents7', label: 'New students (7 days)', icon: 'users', tone: 'violet', to: '/admin/students' },
  { key: 'unfinished', label: 'Unfinished payments', icon: 'card', tone: 'amber', to: '/admin/orders' },
  { key: 'courses', label: 'Live products', icon: 'box', tone: 'blue', to: '/admin/courses' },
  { key: 'pendingReports', label: 'Open reports', icon: 'flag', tone: 'amber', to: '/admin/reports' },
  { key: 'trashed', label: 'In trash', icon: 'trash', tone: 'grey', to: '/admin/courses' },
];
const RANGES = [7, 14, 30];

function Delta({ now, before }) {
  if (before == null) return null;
  if (!before && !now) return <span className="adm-x-delta flat">same as yesterday</span>;
  if (!before) return <span className="adm-x-delta up">new today</span>;
  const pct = Math.round(((now - before) / before) * 100);
  if (pct === 0) return <span className="adm-x-delta flat">same as yesterday</span>;
  return <span className={`adm-x-delta ${pct > 0 ? 'up' : 'down'}`}>{pct > 0 ? '+' : '-'}{Math.abs(pct)}% vs yesterday</span>;
}

/** Sales line chart drawn at the real width of the box, so it fits a phone too. Tap or move over it to see a day. */
function SalesChart({ chart }) {
  const box = useRef(null);
  const [w, setW] = useState(340);
  const [hover, setHover] = useState(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const fit = () => setW(Math.max(220, Math.round(el.clientWidth)));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const H = w < 480 ? 190 : 230;
  const L = 40;
  const R = 10;
  const T = 14;
  const B = 26;
  const max = Math.max(1, ...chart.map((d) => d.amount));
  const nice = (() => {
    const p = 10 ** Math.floor(Math.log10(max));
    const m = max / p;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
  })();
  const n = chart.length;
  const x = (i) => L + (n === 1 ? 0 : (i * (w - L - R)) / (n - 1));
  const y = (v) => T + (1 - v / nice) * (H - T - B);
  const pts = chart.map((d, i) => [x(i), y(d.amount)]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const area = `${line} L${x(n - 1).toFixed(1)},${H - B} L${x(0).toFixed(1)},${H - B} Z`;
  const step = Math.ceil(n / (w < 480 ? 6 : 10));
  const ticks = [0, 0.5, 1].map((f) => f * nice);

  const move = (e) => {
    const r = box.current.getBoundingClientRect();
    const px = e.clientX - r.left;
    const i = Math.round(((px - L) / (w - L - R)) * (n - 1));
    setHover(Math.min(n - 1, Math.max(0, i)));
  };
  const hd = hover != null ? chart[hover] : null;

  return (
    <div className="adm-x-chart" ref={box} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHover(null)}>
      <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label="Sales chart">
        <defs>
          <linearGradient id="admArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#dc2626" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#dc2626" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid-line" x1={L} x2={w - R} y1={y(t)} y2={y(t)} />
            <text className="ax" x={L - 6} y={y(t) + 3} textAnchor="end">
              {t >= 1000 ? `${+(t / 1000).toFixed(1)}k` : Math.round(t)}
            </text>
          </g>
        ))}
        <path className="area" d={area} />
        <path className="line" d={line} />
        {chart.map((d, i) =>
          i === n - 1 || (i % step === 0 && n - 1 - i >= Math.ceil(step / 2)) ? (
            <text key={d.date} className="ax" x={x(i)} y={H - 8} textAnchor="middle">
              {d.date.slice(8)}/{d.date.slice(5, 7)}
            </text>
          ) : null
        )}
        {n <= 14 && pts.map((p, i) => (chart[i].amount > 0 ? <circle key={i} className="dot" cx={p[0]} cy={p[1]} r="3.5" /> : null))}
        {hd && (
          <>
            <line className="cursor" x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} />
            <circle className="dot" cx={x(hover)} cy={y(hd.amount)} r="5" />
          </>
        )}
      </svg>
      {hd && (
        <div className="adm-x-tip" style={{ left: Math.min(w - 60, Math.max(60, x(hover))) }}>
          {fmtDate(hd.date).split(',')[0]}
          <b>{money(hd.amount)}</b>
          {hd.orders} order{hd.orders === 1 ? '' : 's'}
        </div>
      )}
    </div>
  );
}

// This tab looks like a plain help page. The numbers open only when the password is typed into its "Search help" box
// and Enter is pressed. The password is checked by the server and kept in memory only: leaving the tab locks it again.
const TIPS = [
  ['Add a product', 'Products → Add product. Fill the name, price and category, pick a picture, then save.'],
  ['Change the order on the home page', 'Home order → drag the cards, then press Save order. Click a card to edit that product.'],
  ['Give a student a product', 'Students → find the student → Manage → switch the product on.'],
  ['Micro format on or off', 'Students → Manage, or the Micro access tab: use the Micro switch of the product.'],
  ['A payment is stuck', 'Payments → Not finished → Check payment. If Cashfree says PAID, access is given.'],
  ['Close the website for an update', 'Maintenance → switch it on. Switch it off when you are done.'],
  ['Block a bad address', 'IP block → add the address. It is blocked from login, payments and PDFs.'],
  ['Student reported a problem', 'Reports shows what students sent. Mark it done when fixed.'],
];

// The dashboard stays open for a while, so moving to another tab and back does not ask again.
// Kept only in the page's memory (never saved on the device): a reload or closing the site locks it.
const KEEP_MS = 30 * 60 * 1000;
let kept = { key: '', until: 0 };
const keptKey = () => (Date.now() < kept.until ? kept.key : '');
const keep = (key) => {
  kept = key ? { key, until: Date.now() + KEEP_MS } : { key: '', until: 0 };
};

export default function DashboardGate() {
  const [key, setKeyState] = useState(keptKey);
  const setKey = (v) => {
    keep(v);
    setKeyState(v);
  };
  useEffect(() => {
    if (!key) return undefined;
    keep(key); // the 30 minutes count from the last time the dashboard was open
    return () => {
      if (kept.key) keep(kept.key);
    };
  }, [key]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const shown = TIPS.filter(([t, d]) => (t + ' ' + d).toLowerCase().includes(q.trim().toLowerCase()));

  const tryOpen = async () => {
    const v = q;
    if (busy || v.length < 8) return;
    setBusy(true);
    try {
      await adminPost('dashboard.php', { days: 14, dash_key: v });
      setKey(v);
      setQ('');
    } catch {
      /* looks like an ordinary search that found nothing */
    }
    setBusy(false);
  };

  if (key) return <DashboardInner dashKey={key} onLocked={() => setKey('')} />;
  return (
    <div className="adm-x-panel" style={{ maxWidth: 640 }}>
      <div className="adm-x-panel-head">
        <b>Admin guide</b>
      </div>
      <input
        className="adm-input"
        placeholder="Search help…"
        autoComplete="off"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && tryOpen()}
      />
      <div className="adm-x-lp" style={{ marginTop: 12 }}>
        {shown.length === 0 && <p className="adm-muted small" style={{ margin: 0 }}>Nothing found.</p>}
        {shown.map(([t, d]) => (
          <div key={t} className="adm-x-lp-row" style={{ gridTemplateColumns: '1fr' }}>
            <div className="adm-x-lp-main">
              <b style={{ display: 'block', fontSize: '0.88rem' }}>{t}</b>
              <span className="adm-muted small" style={{ whiteSpace: 'normal' }}>{d}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Donut: how many students have nothing / only courses / courses + micro / only micro. */
function MicroSplit({ micro, navigate }) {
  const parts = [
    { key: 'both', label: 'Course + micro', n: micro.both, color: 'var(--a-ok)' },
    { key: 'courseOnly', label: 'Course, no micro', n: micro.courseOnly, color: 'var(--a-brand)' },
    { key: 'microOnly', label: 'Only micro', n: micro.microOnly, color: 'var(--a-warn)' },
    { key: 'none', label: 'Bought nothing', n: micro.none, color: 'var(--a-line-strong)' },
  ];
  const total = parts.reduce((a, p) => a + p.n, 0);
  const R = 54;
  const C = 2 * Math.PI * R;
  let acc = 0;
  const buyers = micro.both + micro.courseOnly + micro.microOnly;
  const pct = (n, t) => (t ? Math.round((n / t) * 100) : 0);
  return (
    <div className="adm-x-panel">
      <div className="adm-x-panel-head">
        <b>Micro format: who bought what</b>
        <button className="adm-btn ghost small" onClick={() => navigate('/admin/micro-access')}>
          Micro access ›
        </button>
      </div>
      {total === 0 ? (
        <p className="adm-muted" style={{ margin: 0 }}>No data yet.</p>
      ) : (
        <>
          <div className="adm-x-donut-wrap">
            <svg className="adm-x-donut" viewBox="0 0 140 140" role="img" aria-label="Students by what they bought">
              <circle cx="70" cy="70" r={R} fill="none" stroke="var(--a-line)" strokeWidth="18" />
              {parts.map((p) => {
                const len = (p.n / total) * C;
                const el = p.n > 0 && (
                  <circle key={p.key} cx="70" cy="70" r={R} fill="none" stroke={p.color} strokeWidth="18" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-acc} transform="rotate(-90 70 70)" />
                );
                acc += len;
                return el;
              })}
              <text x="70" y="66" textAnchor="middle" className="adm-x-donut-n">
                {total}
              </text>
              <text x="70" y="84" textAnchor="middle" className="adm-x-donut-l">
                students
              </text>
            </svg>
            <div className="adm-x-legend">
              {parts.map((p) => (
                <div key={p.key} className="adm-x-legend-row">
                  <i style={{ background: p.color }} />
                  <span>{p.label}</span>
                  <b>{p.n}</b>
                  <small>{pct(p.n, total)}%</small>
                </div>
              ))}
              <p className="adm-muted small" style={{ margin: '6px 0 0' }}>
                Of {buyers} students who bought something, {pct(micro.both + micro.microOnly, buyers)}% also have the micro format.
              </p>
            </div>
          </div>

          {micro.subjects.length > 0 && (
            <>
              <div className="adm-x-section" style={{ marginTop: 16 }}>
                Subject wise: students with the course and how many have micro
              </div>
              <div className="adm-x-subj" style={{ marginTop: 8 }}>
                {micro.subjects.map((s) => {
                  const top = Math.max(1, ...micro.subjects.map((x) => x.owners));
                  return (
                    <button key={s.course_id} type="button" className="adm-x-subj-row" onClick={() => navigate(`/admin/micro-access`)} title="Open Micro access">
                      <img src={s.image} alt="" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
                      <span className="adm-x-subj-main">
                        <b>{s.title}</b>
                        <span className="adm-x-stack" style={{ width: `${Math.max(8, (s.owners / top) * 100)}%` }}>
                          <i style={{ flex: s.micro, background: 'var(--a-ok)' }} />
                          <i style={{ flex: Math.max(0, s.owners - s.micro), background: 'var(--a-brand)' }} />
                        </span>
                      </span>
                      <span className="adm-x-subj-num">
                        <b>
                          {s.micro}/{s.owners}
                        </b>
                        <small>have micro</small>
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="adm-x-legend-inline">
                <span>
                  <i style={{ background: 'var(--a-ok)' }} /> has micro
                </span>
                <span>
                  <i style={{ background: 'var(--a-brand)' }} /> course only
                </span>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

/** "ago" = seconds since the payment, counted by the server. */
function paidWhen(ago) {
  if (ago === null || ago === undefined) return '';
  const at = new Date(Date.now() - Number(ago) * 1000).toISOString();
  return timeAgo(at) || fmtDate(at);
}

function DashboardInner({ dashKey, onLocked }) {
  const navigate = useNavigate();
  const [days, setDays] = useState(14);
  const { data, error, loading, reload } = useLoad(() => adminPost('dashboard.php', { days, dash_key: dashKey }), [days]);

  useEffect(() => {
    if (error && error.code === 'dash_locked') onLocked();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  const sum = useMemo(() => {
    if (!data) return null;
    const total = data.chart.reduce((a, d) => a + d.amount, 0);
    const orders = data.chart.reduce((a, d) => a + d.orders, 0);
    const best = data.chart.reduce((b, d) => (d.amount > b.amount ? d : b), data.chart[0]);
    return { total, orders, avg: total / data.chart.length, best };
  }, [data]);

  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;

  const { stats, chart, purchases } = data;
  const bySubject = data.bySubject || [];
  const topAmt = Math.max(1, ...bySubject.map((s) => s.amount));
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <>
      <div className="adm-x-head">
        <div>
          <h2>{greet}</h2>
          <p>
            {money(stats.revenueToday)} from {stats.ordersToday ?? 0} order{stats.ordersToday === 1 ? '' : 's'} today
            {stats.unfinished > 0 ? ` · ${stats.unfinished} payment${stats.unfinished === 1 ? '' : 's'} not finished` : ''}
          </p>
        </div>
        <div className="adm-row">
          <button className="adm-btn ghost small" onClick={reload}>
            Refresh
          </button>
          <button className="adm-btn ghost small" onClick={() => onLocked()}>
            Hide
          </button>
        </div>
      </div>

      <div className="adm-grid">
        {STAT_CARDS.filter((c) => stats[c.key] !== undefined).map((c) => (
          <div key={c.key} className="adm-card adm-stat" style={{ cursor: 'pointer' }} role="link" tabIndex={0} onClick={() => navigate(c.to)} onKeyDown={(e) => e.key === 'Enter' && navigate(c.to)}>
            <i className={`adm-stat-ico ${c.tone}`}>
              <Icon name={c.icon} size={20} />
            </i>
            <div>
              <span>{c.label}</span>
              <b>{c.format ? c.format(stats[c.key]) : stats[c.key]}</b>
              {c.delta && <Delta now={Number(stats.revenueToday)} before={stats.revenueYesterday != null ? Number(stats.revenueYesterday) : null} />}
            </div>
          </div>
        ))}
      </div>

      <div className="adm-x-panel">
        <div className="adm-x-panel-head">
          <b>Sales – last {days} days</b>
          <div className="adm-pay-tabs">
            {RANGES.map((r) => (
              <button key={r} className={`adm-pay-tab ${days === r ? 'on' : ''}`} onClick={() => setDays(r)}>
                {r} days
              </button>
            ))}
          </div>
        </div>
        <div className="adm-x-summary">
          <div>
            <small>Sales</small>
            <b>{money(sum.total)}</b>
          </div>
          <div>
            <small>Orders</small>
            <b>{sum.orders}</b>
          </div>
          <div>
            <small>Per day</small>
            <b>{money(Math.round(sum.avg))}</b>
          </div>
          <div>
            <small>Best day</small>
            <b>{sum.best.amount > 0 ? `${sum.best.date.slice(8)}/${sum.best.date.slice(5, 7)}` : '–'}</b>
          </div>
        </div>
        <SalesChart chart={chart} />
      </div>

      {data.micro && <MicroSplit micro={data.micro} navigate={navigate} />}

      <div className="adm-x-panel">
        <div className="adm-x-panel-head">
          <b>Best selling subjects · last {days} days</b>
        </div>
        {bySubject.length === 0 ? (
          <p className="adm-muted" style={{ margin: 0 }}>No sales in this period.</p>
        ) : (
          <div className="adm-x-subj">
            {bySubject.map((s, i) => (
              <button key={s.course_id} type="button" className="adm-x-subj-row" onClick={() => navigate(`/admin/courses?edit=${s.course_id}`)} title="Open this product">
                <img src={s.image} alt="" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
                <span className="adm-x-subj-main">
                  <b>
                    {i + 1}. {s.title}
                  </b>
                  <span className="adm-x-subj-bar">
                    <i style={{ width: `${Math.max(4, (s.amount / topAmt) * 100)}%` }} />
                  </span>
                </span>
                <span className="adm-x-subj-num">
                  <b>{money(s.amount)}</b>
                  <small>{s.orders} sold</small>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="adm-x-panel">
        <div className="adm-x-panel-head">
          <b>Latest purchases</b>
          <button className="adm-btn ghost small" onClick={() => navigate('/admin/orders')}>
            All payments ›
          </button>
        </div>
        {purchases.length === 0 ? (
          <p className="adm-muted" style={{ margin: 0 }}>No purchases yet.</p>
        ) : (
          <div className="adm-x-lp">
            {purchases.map((p, i) => (
              <div key={i} className="adm-x-lp-row">
                {p.course_image ? <img src={p.course_image} alt="" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} /> : <span className="ph" />}
                <div className="adm-x-lp-main">
                  <button type="button" className="adm-x-link t" style={{ display: 'block', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} onClick={() => p.course_id && navigate(`/admin/courses?edit=${p.course_id}`)}>
                    {p.kind === 'micro' && <span className="adm-chip" style={{ marginRight: 6 }}>Micro</span>}
                    {p.course_title || `Product #${p.course_id}`}
                  </button>
                  <button type="button" className="adm-x-link s" style={{ display: 'block', maxWidth: '100%', fontWeight: 500, color: 'var(--a-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} onClick={() => navigate(`/admin/students?manage=${encodeURIComponent(p.user_email)}`)}>
                    <span className="adm-stu-av" style={{ display: 'inline-grid', width: 18, height: 18, fontSize: '0.6rem', borderRadius: 6, verticalAlign: 'middle', marginRight: 6 }}>
                      {initial(p.user_name, p.user_email)}
                    </span>
                    {p.user_name || p.user_email}
                  </button>
                </div>
                <div className="adm-x-lp-side">
                  <b>{money(p.amount)}</b>
                  <small>{paidWhen(p.ago)}</small>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
