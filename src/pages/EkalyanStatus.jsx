/** eKalyan status: opens the official eKalyan login. No password, OTP or student detail is ever asked for on our page. */
import React, { useEffect } from 'react';
import './Tools.css';
import './AdmitCard.css';

export default function EkalyanStatus() {
  useEffect(() => {
    document.title = 'eKalyan Status | PREMium Mind';
  }, []);

  return (
    <div className="tl-page">
      <main className="tl-wrap">
        <section className="ac-hero">
          <h2>Check your eKalyan status</h2>
          <p>Log in on the official eKalyan website. Press Back to return here.</p>
        </section>
        <a className="ac-open" href="https://ekalyan.cgg.gov.in/student.do" rel="noopener noreferrer">
          Open official eKalyan login
        </a>
        <small>Never type your eKalyan password or OTP on any other website, including this one.</small>
      </main>
    </div>
  );
}
