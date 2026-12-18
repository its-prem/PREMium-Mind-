/**
 * eKalyan status: the student asks for the OTP eKalyan sends to their own mobile and sees the application status here.
 * This is NOT the official site and never asks for a password.
 */
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SITE_API } from '../lib/api';
import { goBack } from '../lib/goBack';
import './Tools.css';
import './EkalyanHelp.css';

/** mobile -> OTP -> status; the OTP is the one eKalyan sends to the student's own mobile, a password is never asked */
function StatusCheck() {
  const [mobile, setMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [token, setToken] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const call = async (body) => {
    const res = await fetch(`${SITE_API}/ekalyan_status.php`, {
      method: 'POST',
      mode: 'cors',
      credentials: 'omit',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return res.json();
  };

  const run = async (body, done) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const d = await call(body);
      if (d.status === 'success') done(d);
      else setError(d.message || 'Something went wrong.');
    } catch {
      setError('Could not reach the server. Check your internet and try again.');
    }
    setBusy(false);
  };

  const reset = () => {
    setToken('');
    setOtp('');
    setResult(null);
    setError('');
  };

  if (result) {
    return (
      <section className="ek-block">
        <h3>Your status</h3>
        {result.tables.map((rows, i) => (
          <div className="ek-table" key={i}>
            {rows.map((cells, r) => (
              <div className={r === 0 ? 'ek-row head' : 'ek-row'} key={r}>
                {cells.map((c, k) => (
                  <span key={k}>{c}</span>
                ))}
              </div>
            ))}
          </div>
        ))}
        {!result.tables.length && <p className="ek-text">{result.text || 'eKalyan showed no application for this number.'}</p>}
        <button type="button" className="ek-link" onClick={reset}>
          Check again
        </button>
      </section>
    );
  }

  return (
    <form
      className="ek-block ek-check"
      onSubmit={(e) => {
        e.preventDefault();
        if (!token) {
          if (!/^[6-9]\d{9}$/.test(mobile)) return setError('Enter your 10 digit mobile number.');
          run({ action: 'send', mobile }, (d) => setToken(d.token));
        } else {
          if (!/^\d{4,8}$/.test(otp)) return setError('Enter the OTP you received.');
          run({ action: 'verify', token, otp }, setResult);
        }
      }}
      noValidate
    >
      <h3>See your status</h3>
      <p>Use the mobile number you gave in your scholarship application. eKalyan sends an OTP to it. We never ask for a password, and nothing is saved.</p>
      <input inputMode="numeric" maxLength={10} placeholder="Mobile number" value={mobile} readOnly={!!token} onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))} />
      {token && <input inputMode="numeric" maxLength={8} placeholder="OTP" value={otp} autoFocus onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} />}
      {error && <p className="ek-error" role="alert">{error}</p>}
      <button type="submit" className="ek-save" disabled={busy}>
        {busy ? 'Please wait…' : token ? 'Show my status' : 'Send OTP'}
      </button>
      {token && (
        <button type="button" className="ek-link" onClick={reset}>
          Use another number
        </button>
      )}
    </form>
  );
}

export default function EkalyanHelp() {
  const navigate = useNavigate();

  useEffect(() => {
    document.title = 'eKalyan Status | PREMium Mind';
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="tl-page">
      <header className="tl-top">
        <button type="button" className="tl-back" aria-label="Back" onClick={() => goBack(navigate, '/')}>
          <ion-icon name="arrow-back-outline"></ion-icon>
        </button>
        <div>
          <h1>eKalyan Status</h1>
          <p>Scholarship application</p>
        </div>
        <img className="tl-logo" src="/small-logo.png" alt="" />
      </header>

      <main className="tl-wrap">
        <section className="ek-hero">
          <h2>Check your scholarship status</h2>
          <small>This is a PREMium Mind page, not the official eKalyan site. We never ask for your password.</small>
        </section>
        <StatusCheck />
      </main>
    </div>
  );
}
