/** eKalyan status: opens the official eKalyan login. No password, OTP or student detail is ever asked for on our page. */
import React, { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import SyllabusViewer from './SyllabusViewer';
import EkalyanNotices from '../components/EkalyanNotices';
import { useSiteConfig } from '../lib/siteConfig';
import { goBackOrHome } from '../lib/goBack';
import './Tools.css';
import './AdmitCard.css';
import './EkalyanStatus.css';

export default function EkalyanStatus() {
  const site = useSiteConfig();
  const navigate = useNavigate();
  // the student's own status screenshot or PDF: held in this page only, never uploaded or saved
  const [doc, setDoc] = useState(null); // { name, file } | { name, image }
  const [error, setError] = useState('');

  useEffect(() => () => doc?.image && URL.revokeObjectURL(doc.image), [doc]);

  const pick = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const isPdf = file.type === 'application/pdf';
    if (!isPdf && !/^image\/(png|jpeg|webp)$/.test(file.type)) return setError('Choose a PDF or a screenshot.');
    if (file.size > 10 * 1024 * 1024) return setError('This file is too big (10 MB at most).');
    setError('');
    setDoc(isPdf ? { name: file.name, file } : { name: file.name, image: URL.createObjectURL(file) });
  };

  useEffect(() => {
    document.title = 'eKalyan Status | PREMium Mind';
  }, []);

  // switched on by the admin: everything happens on our own dashboard
  if (site.ekalyan) return <Navigate to="/ekalyan/dashboard" replace />;

  return (
    <div className="tl-page">
      <header className="tl-top">
        <button type="button" className="tl-back" aria-label="Back" onClick={() => goBackOrHome(navigate)}>
          <ion-icon name="arrow-back-outline"></ion-icon>
        </button>
        <div>
          <h1>eKalyan Status</h1>
          <p>Scholarship status and updates</p>
        </div>
        <img className="tl-logo" src="/small-logo.png" alt="" />
      </header>
      <main className="tl-wrap">
        <section className="ac-hero">
          <h2>Check your eKalyan status</h2>
          <p>Log in on the official eKalyan website. Press Back to return here.</p>
        </section>
        <a className="ac-open" href="https://ekalyan.cgg.gov.in/student.do" rel="noopener noreferrer">
          Open official eKalyan login
        </a>
        <EkalyanNotices />
        <section className="ek-own">
          <h3>See your saved status here</h3>
          <p>On eKalyan, take a screenshot of your status or save it as a PDF, then open it here.</p>
          <label className="ac-open ek-pick">
            Open my status file
            <input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" onChange={pick} />
          </label>
          {error && <p role="alert">{error}</p>}
          <small>It stays on your phone and is gone when you leave this page. This is your own copy, not a live check.</small>
        </section>
        {doc && <SyllabusViewer name="My eKalyan status" file={doc.file} image={doc.image} backLabel="eKalyan" onClose={() => setDoc(null)} />}
        <small>Never type your eKalyan password or OTP on any other website, including this one.</small>
      </main>
    </div>
  );
}
