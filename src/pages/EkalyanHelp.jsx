/**
 * eKalyan help: a guide for students who have trouble logging in to the scholarship site.
 * This is NOT the official site and never asks for an ID or password; the button opens the real eKalyan login.
 */
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SITE_API } from '../lib/api';
import { goBack } from '../lib/goBack';
import './Tools.css';
import './EkalyanHelp.css';

const LOGIN_URL = 'https://ekalyan.cgg.gov.in/student.do';
const NOTE_KEY = 'pm_ekalyan_id';

const STEPS = [
  { t: 'Open the login page', d: 'Tap the button above. On the page choose "Track" (ट्रैक करें), not "Apply" or "Edit".' },
  { t: 'Choose how to enter', d: 'Pick "Password" if you remember it. Pick "OTP" if you forgot the password: the OTP goes to the mobile number given in your application.' },
  { t: 'Type your User ID', d: 'Type it exactly as you saved it. Do not add a space before or after it.' },
  { t: 'Fill the captcha', d: 'Type the letters or numbers shown. If it is hard to read, tap the refresh icon next to it for a new one.' },
  { t: 'Tap Submit and look at your status', d: 'After login your application status is shown on the page.' },
];

const FIXES = [
  { t: 'I forgot my password', d: 'On the login page choose OTP instead of Password. The OTP comes on the registered mobile number. After login, set a new password from the options on the page.' },
  { t: 'I forgot my User ID', d: 'Look in the SMS or print-out you got when you applied. If you cannot find it, ask your college office: they can see your application.' },
  { t: 'OTP is not coming', d: 'Wait 2 minutes and try once more. Check the SMS spam folder, and that the phone has network. The OTP goes to the mobile number in your application, which may be an old number. Your college office can tell you which number it is.' },
  { t: 'Captcha says wrong', d: 'Tap the refresh icon and type the new captcha. Letters can be capital or small, type them exactly as shown. Do not keep the page open for a long time: the captcha expires.' },
  { t: 'The site is slow or does not open', d: 'The site is busy in the daytime, near last dates especially. Try early in the morning or late at night. Use the same phone or laptop for the whole login and do not press Submit again and again.' },
  { t: 'It says wrong ID or password again and again', d: 'Stop after 3 tries so the account is not locked. Then use the OTP option, or ask your college office to check the ID.' },
  { t: 'My status looks stuck', d: 'Most of the time your college has to verify the application first. Ask your college scholarship office whether they have verified it. Keep your application number with you when you ask.' },
];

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
      <h3>See your status here</h3>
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
  const [note, setNote] = useState(() => {
    try {
      return localStorage.getItem(NOTE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    document.title = 'eKalyan Login Help | PREMium Mind';
    window.scrollTo(0, 0);
  }, []);

  const save = (e) => {
    e.preventDefault();
    try {
      if (note.trim()) localStorage.setItem(NOTE_KEY, note.trim());
      else localStorage.removeItem(NOTE_KEY);
      setSaved(true);
    } catch {
      /* storage blocked */
    }
  };

  return (
    <div className="tl-page">
      <header className="tl-top">
        <button type="button" className="tl-back" aria-label="Back" onClick={() => goBack(navigate, '/')}>
          <ion-icon name="arrow-back-outline"></ion-icon>
        </button>
        <div>
          <h1>eKalyan Help</h1>
          <p>Scholarship login and status</p>
        </div>
        <img className="tl-logo" src="/small-logo.png" alt="" />
      </header>

      <main className="tl-wrap">
        <section className="ek-hero">
          <h2>Check your scholarship status</h2>
          <p>See it here with an OTP, or follow the steps below if it does not work.</p>
          <a className="ek-open" href={LOGIN_URL} target="_blank" rel="noopener noreferrer">
            Open eKalyan login
            <ion-icon name="open-outline"></ion-icon>
          </a>
          <small>This is a guide by PREMium Mind, not the official eKalyan site. We never ask for your password.</small>
        </section>

        <StatusCheck />

        <section className="ek-block">
          <h3>Steps to see your status</h3>
          <ol className="ek-steps">
            {STEPS.map((s) => (
              <li key={s.t}>
                <b>{s.t}</b>
                <span>{s.d}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="ek-block">
          <h3>Problems and what to do</h3>
          {FIXES.map((f) => (
            <details key={f.t} className="ek-fix">
              <summary>{f.t}</summary>
              <p>{f.d}</p>
            </details>
          ))}
        </section>

        <form className="ek-block ek-note" onSubmit={save}>
          <h3>Remember my User ID</h3>
          <p>Saved only on this phone. Never write your password here.</p>
          <input
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              setSaved(false);
            }}
            placeholder="Your eKalyan User ID"
            autoComplete="off"
            maxLength={40}
          />
          <button type="submit" className="ek-save">
            {saved ? 'Saved' : 'Save on this phone'}
          </button>
        </form>
      </main>
    </div>
  );
}
