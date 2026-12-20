import React, { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FAQ, faqJsonLd } from '../lib/faq';
import { goBackOrHome } from '../lib/goBack';
import './Tools.css';
import './Help.css';

/** Help and frequently asked questions. The questions are also given to Google as FAQ data (src/lib/faq.js). */
export default function Help() {
  const navigate = useNavigate();
  useEffect(() => {
    document.title = 'Help & FAQ | PREMium Mind';
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="tl-page">
      <header className="tl-top">
        <button type="button" className="tl-back" aria-label="Back" onClick={() => goBackOrHome(navigate)}>
          <ion-icon name="arrow-back-outline"></ion-icon>
        </button>
        <div>
          <h1>Help &amp; FAQ</h1>
          <p>Answers to common questions</p>
        </div>
        <img className="tl-logo" src="/small-logo.png" alt="" />
      </header>

      <main className="tl-wrap hp-wrap">
        <p className="hp-intro">
          PREMium Mind brings notes, previous year question papers, important questions, the JUT syllabus, JUT notices, mock tests
          and free PDF tools together for Polytechnic and Engineering students of Jharkhand.
        </p>
        <div className="hp-list">
          {FAQ.map(([q, a]) => (
            <details key={q} className="hp-item">
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
        <p className="hp-more">
          Still stuck? Use the contact form at the bottom of the <Link to="/">home page</Link> and we will reply on WhatsApp.
        </p>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqJsonLd() }} />
      </main>
    </div>
  );
}
