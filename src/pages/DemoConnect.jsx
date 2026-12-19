/** Learning demo: how a page gets data through our server and makes a PDF. Fictional university, made-up data. */
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SITE_API } from '../lib/api';
import { demoCardPdf } from '../lib/demoPdf';
import { goBack } from '../lib/goBack';
import { saveFile } from '../lib/saveFile';
import './Tools.css';
import './DemoConnect.css';

const STEPS = [
  'The form on this page sends what you type to our server.',
  'The server checks it and gets the data. A real project uses an official API here; this demo makes the data up.',
  'The server answers in JSON and the page shows it.',
  'The download button builds a PDF from that answer, on your own device.',
];
const RULES = [
  'Use an official API, or get written permission first.',
  'Never copy the logo, signature or documents of a real institute.',
  'Never ask for passwords or OTPs, and never try to get past a captcha.',
  'Do not save or share other people\'s personal data.',
  'Limit how often your server calls another website.',
];

export default function DemoConnect() {
  const navigate = useNavigate();
  const [reg, setReg] = useState('');
  const [sem, setSem] = useState('1');
  const [course, setCourse] = useState('cs');
  const [card, setCard] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = 'Connection Demo | PREMium Mind';
    window.scrollTo(0, 0);
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (reg.length !== 11) return setError('Type any 11 digits. Do not use a real registration number.');
    setError('');
    setCard(null);
    setBusy(true);
    try {
      const res = await fetch(`${SITE_API}/demo_admit_card.php`, {
        method: 'POST',
        mode: 'cors',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reg, sem, course }),
      });
      const d = await res.json();
      if (d.status === 'success') setCard(d.card);
      else setError(d.message || 'Something went wrong.');
    } catch {
      setError('Could not reach the demo server. Is demo_admit_card.php uploaded?');
    }
    setBusy(false);
  };

  return (
    <div className="tl-page">
      <header className="tl-top">
        <button type="button" className="tl-back" aria-label="Back" onClick={() => goBack(navigate, '/')}>
          <ion-icon name="arrow-back-outline"></ion-icon>
        </button>
        <div>
          <h1>Connection Demo</h1>
          <p>For learning only</p>
        </div>
        <img className="tl-logo" src="/small-logo.png" alt="" />
      </header>

      <main className="tl-wrap">
        <p className="dm-warn">Demo University is not real. All data here is made up, and the PDF is not an admit card.</p>

        <form className="dm-block dm-form" onSubmit={submit} noValidate>
          <label>
            Roll No. (any 11 digits)
            <input inputMode="numeric" maxLength={11} autoComplete="off" placeholder="00000000000" value={reg} onChange={(e) => setReg(e.target.value.replace(/\D/g, ''))} />
          </label>
          <label>
            Semester
            <select value={sem} onChange={(e) => setSem(e.target.value)}>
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
              <option value="cs">Computer Science</option>
              <option value="me">Mechanical</option>
              <option value="ee">Electrical</option>
            </select>
          </label>
          {error && <p className="dm-error" role="alert">{error}</p>}
          <button type="submit" className="dm-btn" disabled={busy}>
            {busy ? 'Getting…' : 'Get sample card'}
          </button>
        </form>

        {card && (
          <section className="dm-block dm-card">
            <span className="dm-stamp">SAMPLE</span>
            <h3>{card.university}</h3>
            <p>
              {card.name} · {card.course} · Semester {card.semester}
            </p>
            <ul>
              {card.subjects.map((s) => (
                <li key={s.code}>
                  <b>{s.name}</b>
                  <span>
                    {s.date} · {s.time}
                  </span>
                </li>
              ))}
            </ul>
            <button type="button" className="dm-btn" onClick={() => saveFile(demoCardPdf(card), 'demo-sample-card.pdf', 'application/pdf')}>
              Download PDF
            </button>
          </section>
        )}

        <section className="dm-block">
          <h3>How the connection works</h3>
          <ol>
            {STEPS.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <h3>Rules</h3>
          <ul className="dm-rules">
            {RULES.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
