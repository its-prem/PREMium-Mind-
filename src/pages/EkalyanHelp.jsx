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

/** mobile -> OTP -> academic year -> status. The OTP is the one eKalyan sends to the student's own mobile; a password is never asked */
function StatusCheck() {
  const [mobile, setMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [token, setToken] = useState('');
  const [years, setYears] = useState(null); // set once the OTP is right
  const [year, setYear] = useState('');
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
      else {
        setError(d.message || 'Something went wrong.');
        if (/^(The OTP|Your session)/.test(d.message || '') && years) {
          setYears(null); // the session is over: start again from the mobile number
          setToken('');
          setResult(null);
        }
      }
    } catch {
      setError('Could not reach the server. Check your internet and try again.');
    }
    setBusy(false);
  };

  const reset = () => {
    if (token) call({ action: 'end', token }).catch(() => {});
    setToken('');
    setOtp('');
    setYears(null);
    setYear('');
    setResult(null);
    setError('');
  };

  const submit = (e) => {
    e.preventDefault();
    if (!token) {
      if (!/^[6-9]\d{9}$/.test(mobile)) return setError('Enter your 10 digit mobile number.');
      return run({ action: 'send', mobile }, (d) => setToken(d.token));
    }
    if (!years) {
      if (!/^\d{4,8}$/.test(otp)) return setError('Enter the OTP you received.');
      return run({ action: 'verify', token, otp }, (d) => {
        setYears(d.years?.length ? d.years : []);
        setYear(d.years?.[0] || '');
      });
    }
    if (!year) return setError('Choose the academic year.');
    return run({ action: 'status', token, year }, setResult);
  };

  const step = !token ? 'mobile' : !years ? 'otp' : 'year';

  return (
    <>
      <form className="ek-block ek-check" onSubmit={submit} noValidate>
        <h3>See your status</h3>
        {step === 'mobile' && <p>Use the mobile number you gave in your scholarship application. eKalyan sends an OTP to it. We never ask for a password, and nothing is saved.</p>}
        {step !== 'year' && (
          <input inputMode="numeric" maxLength={10} placeholder="Mobile number" value={mobile} readOnly={step !== 'mobile'} onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))} />
        )}
        {step === 'otp' && <input inputMode="numeric" maxLength={8} placeholder="OTP" value={otp} autoFocus onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} />}
        {step === 'year' && (
          <label className="ek-year">
            Academic year
            <select value={year} onChange={(e) => setYear(e.target.value)}>
              <option value="">Select year</option>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
        )}
        {error && <p className="ek-error" role="alert">{error}</p>}
        <button type="submit" className="ek-save" disabled={busy}>
          {busy ? 'Please wait…' : step === 'mobile' ? 'Send OTP' : step === 'otp' ? 'Verify OTP' : 'Show my status'}
        </button>
        {step !== 'mobile' && (
          <button type="button" className="ek-link" onClick={reset}>
            {step === 'year' ? 'Finish and clear' : 'Use another number'}
          </button>
        )}
      </form>

      {result && (
        <section className="ek-block">
          <h3>Status for {result.year}</h3>
          {result.empty ? (
            <p className="ek-text">eKalyan has no application for you in {result.year}. Try another year.</p>
          ) : (
            <>
              {result.state.map(([label, value]) => (
                <div className="ek-state" key={label}>
                  <small>{label}</small>
                  <b>{value}</b>
                </div>
              ))}
              <dl className="ek-details">
                {result.details.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              {result.docs.length > 0 && (
                <>
                  <h4>Documents</h4>
                  <ul className="ek-docs">
                    {result.docs.map(([name, there]) => (
                      <li key={name} className={there ? 'yes' : 'no'}>
                        <span>{name}</span>
                        <em>{there ? 'Uploaded' : 'Not uploaded'}</em>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </>
          )}
        </section>
      )}
    </>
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
