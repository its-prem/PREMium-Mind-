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
    <div className="tl-page tl-home">
      <header className="tl-top tl-dock">
        <button type="button" className="tl-back" aria-label="Back" onClick={() => goBackOrHome(navigate)}>
          <ion-icon name="arrow-back-outline"></ion-icon>
        </button>
        <div>
          <h1>Help &amp; FAQ</h1>
          <p>Answers to common questions</p>
        </div>
        <img className="tl-logo" src="/small-logo.png?v=2" alt="" />
      </header>

      <main className="tl-wrap hp-wrap">
        <section className="hp-intro">
          <span className="hp-intro-tag">About PREMium Mind</span>
          <h2>Everything a Diploma and Engineering student needs, in one place.</h2>
          <p>
            Notes, previous year question papers, important questions, the JUT syllabus, JUT notices, mock tests and free PDF tools,
            made for Polytechnic and Engineering students of Jharkhand.
          </p>
          <ul className="hp-chips" aria-label="What you get">
            <li>Notes</li>
            <li>PYQ</li>
            <li>JUT Syllabus</li>
            <li>Notices</li>
            <li>Mock tests</li>
            <li>PDF tools</li>
          </ul>
        </section>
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
