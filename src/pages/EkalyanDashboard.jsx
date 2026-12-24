/**
 * The student's eKalyan application, shown only through an officially approved eKalyan API (server/ekalyan_api.php).
 * The login form appears only when the server says that approval is in place. Nothing is kept: the password is cleared
 * as soon as it is sent, and the details are gone when the student leaves the page.
 */
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SITE_API } from '../lib/api';
import { goBackOrHome } from '../lib/goBack';
import EkalyanNotices from '../components/EkalyanNotices';
import './Tools.css';
import './AdmitCard.css';
import './EkalyanDashboard.css';

async function call(body) {
  const res = await fetch(`${SITE_API}/ekalyan_api.php`, {
    method: 'POST',
    mode: 'cors',
    credentials: 'omit',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const d = await res.json().catch(() => null);
  if (d?.status !== 'success') throw new Error(d?.message || 'Something went wrong. Please try again.');
  return d;
}

// developer's computer only: ?demo shows the whole flow with made-up answers, nothing is sent anywhere
const isDemo = () => import.meta.env.DEV && new URLSearchParams(window.location.search).has('demo');

const Rows = ({ title, values }) => {
  const rows = Object.entries(values || {}).filter(([, v]) => v !== null && v !== undefined && v !== '');
  if (!rows.length) return null;
  return (
    <section className="ek-card">
      <h3>{title}</h3>
      <dl>
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{String(v)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
};

// a document link is shown only when it points to a government address
const govLink = (url) => {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.hostname.endsWith('.gov.in') ? u.href : null;
  } catch {
    return null;
  }
};

export default function EkalyanDashboard() {
  const navigate = useNavigate();
  const [enabled, setEnabled] = useState(null); // null while asking the server
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [data, setData] = useState(null);
  const [sample] = useState(isDemo);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    document.title = 'eKalyan Dashboard | PREMium Mind';
    let cancelled = false;
    (sample ? Promise.resolve({ enabled: true }) : call({ action: 'check' }))
      .then((d) => !cancelled && setEnabled(d.enabled === true))
      .catch(() => !cancelled && setEnabled(false));
    return () => {
      cancelled = true;
    };
  }, [sample]);

  const login = async (e) => {
    e.preventDefault();
    if (!userId.trim() || !password) return setError('Enter your user ID and password.');
    setBusy(true);
    setError('');
    try {
      if (import.meta.env.DEV && sample) setData((await import('./ekalyanSample.js')).default);
      else setData((await call({ action: 'login', userId: userId.trim(), password })).data);
    } catch (err) {
      setError(err.message);
    }
    setPassword('');
    setBusy(false);
  };

  const clear = () => {
    setData(null);
    setUserId('');
  };

  return (
    <div className="tl-page tl-home">
      <header className="tl-top tl-dock">
        <button type="button" className="tl-back" aria-label="Back" onClick={() => goBackOrHome(navigate)}>
          <ion-icon name="arrow-back-outline"></ion-icon>
        </button>
        <div>
          <h1>eKalyan</h1>
          <p>My scholarship application</p>
        </div>
        <img className="tl-logo" src="/small-logo.png?v=2" alt="" />
      </header>
      <main className="tl-wrap">
        <section className="ac-hero">
          <h2>My eKalyan application</h2>
          {!data && enabled && <p>Log in with your eKalyan account. Your password is not saved.</p>}
        </section>

        {sample && <p className="ek-sample">SAMPLE DATA for testing. This is not a real application.</p>}
        {error && <p className="ek-error" role="alert">{error}</p>}

        {!data && enabled === null && <p className="ek-note">Please wait…</p>}
        {!data && enabled === false && <p className="ek-note">eKalyan login is not available on PREMium Mind yet. It will open once eKalyan approves it.</p>}
        {!data && enabled && (
          <form className="ek-card ek-form" onSubmit={login}>
            <label>
              User ID / Mobile number
              <input value={userId} onChange={(e) => setUserId(e.target.value)} autoComplete="username" maxLength={60} />
            </label>
            <label>
              Password
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" maxLength={200} />
            </label>
            <button type="submit" className="ac-open" disabled={busy}>
              {busy ? 'Logging in…' : 'Log in'}
            </button>
          </form>
        )}

        {data && (
          <>
            <Rows title="Student" values={data.student} />
            <Rows title="Application" values={data.application} />
            <Rows title="Payment" values={data.payment} />
            {data.documents?.length > 0 && (
              <section className="ek-card">
                <h3>Documents</h3>
                <dl>
                  {data.documents.map((doc, i) => (
                    <div key={i}>
                      <dt>{doc.name}</dt>
                      <dd>
                        {doc.status}
                        {govLink(doc.url) && (
                          <a href={govLink(doc.url)} rel="noopener noreferrer">
                            Open original
                          </a>
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}
            {data.remarks?.length > 0 && (
              <section className="ek-card">
                <h3>Pending actions and remarks</h3>
                <ul>
                  {data.remarks.map((r, i) => (
                    <li key={i}>{String(r)}</li>
                  ))}
                </ul>
              </section>
            )}
            <Rows title="Other details" values={data.other} />
            <button type="button" className="ac-link" onClick={clear}>
              Clear my details
            </button>
          </>
        )}
        {!data && <EkalyanNotices />}
      </main>
    </div>
  );
}
