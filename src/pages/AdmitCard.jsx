/**
 * JUT admit card: our form, and the card shown here. JUT gives it without a password; server/jut_admit_card.php only
 * passes it through (nothing is saved). The copy to print is JUT's own page.
 */
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SITE_API } from '../lib/api';
import { goBack } from '../lib/goBack';
import { noticeDate, useJutNotices } from '../lib/jutNotices';
import './Tools.css';
import './AdmitCard.css';

const PORTAL = 'https://jutgyanjyoti.jharkhand.gov.in';
const COURSES = [
  ['1', 'Diploma'],
  ['2', 'B.Tech / B.Arch / BHMCT'],
  ['3', 'Ph.D'],
  ['4', 'B.Pharma'],
  ['5', 'MBA'],
  ['6', 'MCA'],
  ['7', 'M.Tech'],
  ['8', 'D.Pharma'],
  ['9', 'B.B.A / B.C.A'],
];

// the address JUT's own "Get Admit Card" button opens (their page writes "=" as "JUT")
const cardUrl = (reg, sem, course) => `${PORTAL}/AdmitCard/${course === '3' ? 'IndexPhd' : 'Index'}?p=${btoa(`RegNo=${reg}&Sem=${sem}&Cid=${course}`).replace(/=/g, 'JUT')}`;

function CardView({ card, onBack }) {
  const rows = [
    ['Registration No.', card.reg],
    ["Father's name", card.father],
    ['Branch', card.branch],
    ['Institute', card.institute],
    ['Exam centre', card.center],
  ].filter(([, value]) => value);
  return (
    <section className="ac-card">
      <div className="ac-who">
        {card.photo && <img src={`data:image/jpeg;base64,${card.photo}`} alt="" />}
        <div>
          <b>{card.name}</b>
          <span>{card.exam}</span>
        </div>
      </div>
      <dl>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <h3>Exam dates</h3>
      <ul>
        {card.subjects.map((sub) => (
          <li key={sub.code + sub.name}>
            <b>{sub.name}</b>
            <small>{sub.code}</small>
            <span>
              {sub.date}
              {sub.time && ` | ${sub.time}`}
            </span>
          </li>
        ))}
      </ul>
      <a className="ac-open" href={card.url} rel="noopener noreferrer">
        Download admit card PDF
        <ion-icon name="download-outline"></ion-icon>
      </a>
      <p>JUT's official card opens. Tap Print there and choose "Save as PDF". Press Back to return here.</p>
      <button type="button" className="ac-link" onClick={onBack}>
        Check another
      </button>
    </section>
  );
}

export default function AdmitCard() {
  const navigate = useNavigate();
  const { latest, archive } = useJutNotices();
  // kept for this tab, so pressing Back from JUT's page shows the form filled in
  const [last] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem('pm_admit_form')) || {};
    } catch {
      return {};
    }
  });
  const [reg, setReg] = useState(last.reg || '');
  const [sem, setSem] = useState(last.sem || '');
  const [course, setCourse] = useState(last.course || '1');
  const [error, setError] = useState('');
  const [card, setCard] = useState(null);
  const [busy, setBusy] = useState(false);

  // open = true: go straight to JUT's own card. false: show the exam dates here first
  const submit = async (e, open = true) => {
    e.preventDefault();
    if (busy) return;
    if (reg.length !== 11) return setError('Enter your 11 digit registration number.');
    if (!sem) return setError('Select your semester.');
    setError('');
    try {
      sessionStorage.setItem('pm_admit_form', JSON.stringify({ reg, sem, course }));
    } catch {
      /* storage blocked */
    }
    if (course === '3') return window.location.assign(cardUrl(reg, sem, course)); // Ph.D: JUT's page only
    setBusy(true);
    try {
      const res = await fetch(`${SITE_API}/jut_admit_card.php`, {
        method: 'POST',
        mode: 'cors',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reg, sem, course }),
      });
      const d = await res.json();
      // same tab: no pop-up blocker, works inside the app too, and Back returns here
      if (d.status === 'success' && open) return window.location.assign(cardUrl(reg, sem, course));
      if (d.status === 'success') setCard({ ...d.card, url: cardUrl(reg, sem, course) });
      else if (d.status === 'not_found') setError('JUT has no admit card for this. Check the number and semester, or ask your institute whether your exam form is approved.');
      else setError(d.message || 'Could not get the admit card.');
    } catch {
      setError('Could not get the admit card. Check your internet and try again.');
    }
    setBusy(false);
  };

  const notices = [...latest, ...archive].filter((n) => /admit|exam/i.test(n.title)).slice(0, 4);

  useEffect(() => {
    document.title = 'JUT Admit Card | PREMium Mind';
    window.scrollTo(0, 0);
  }, []);

  // coming back with the Back button can restore the page as it was left, with the button still busy
  useEffect(() => {
    const back = () => setBusy(false);
    window.addEventListener('pageshow', back);
    return () => window.removeEventListener('pageshow', back);
  }, []);

  useEffect(() => {
    if (card) window.scrollTo(0, 0);
    else setBusy(false);
  }, [card]);

  return (
    <div className="tl-page">
      <header className="tl-top">
        <button type="button" className="tl-back" aria-label="Back" onClick={() => goBack(navigate, '/')}>
          <ion-icon name="arrow-back-outline"></ion-icon>
        </button>
        <div>
          <h1>Admit Card</h1>
          <p>Jharkhand University of Technology</p>
        </div>
        <img className="tl-logo" src="/small-logo.png" alt="" />
      </header>

      <main className="tl-wrap">
        <section className="ac-hero">
          <img src="/jut-logo.png" alt="" width="72" height="72" />
          <h2>Download your JUT admit card</h2>
        </section>

        {card ? (
          <CardView card={card} onBack={() => setCard(null)} />
        ) : (
        <form className="ac-form" onSubmit={submit} noValidate>
          <label>
            Registration No.
            <input inputMode="numeric" autoComplete="off" maxLength={11} placeholder="11 digit number" value={reg} onChange={(e) => setReg(e.target.value.replace(/\D/g, ''))} />
          </label>
          <label>
            Semester
            <select value={sem} onChange={(e) => setSem(e.target.value)}>
              <option value="">Select semester</option>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={n}>
                  Semester {n}
                </option>
              ))}
            </select>
          </label>
          <label>
            Course
            <select value={course} onChange={(e) => setCourse(e.target.value)}>
              {COURSES.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          {error && <p className="ac-error" role="alert">{error}</p>}
          {error && (
            <a className="ac-link" href={PORTAL + '/AdmitCard/RequestAdmitCard'} target="_blank" rel="noopener noreferrer">
              Try on the official JUT page
            </a>
          )}
          <button type="submit" className="ac-open" disabled={busy}>
            {busy ? 'Checking with JUT…' : 'View / Download Admit Card'}
          </button>
          <small>JUT's official card opens. Tap PRINT there to print it or choose "Save as PDF". Press Back to return.</small>
          <button type="button" className="ac-link" disabled={busy} onClick={(e) => submit(e, false)}>
            Only see my exam dates here
          </button>
          <small>Comes straight from JUT's server. Nothing you type is saved here.</small>
        </form>
        )}

        {notices.length > 0 && (
          <section className="ac-news">
            <h3>Exam notices</h3>
            {notices.map((n) => (
              <button key={n.key || n.title} type="button" onClick={() => navigate('/notices')}>
                <span>{n.title}</span>
                {n.date && <em>{noticeDate(n.date)}</em>}
              </button>
            ))}
          </section>
        )}
      </main>
    </div>
  );
}
