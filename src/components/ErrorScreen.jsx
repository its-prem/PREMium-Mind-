/**
 * One look for the error pages of the website: 403 (access denied), 500 (server error) and the crash page.
 * (The 404 page, NotFound.jsx, has the same look.) It uses only plain links, so it also works outside the router
 * (inside ErrorBoundary). Styles: pages/NotFound.css.
 */
import React, { useState } from 'react';
import { reportError } from '../lib/errorReport';
import '../styles/theme.css';
import '../pages/NotFound.css';

const VARIANTS = {
  403: {
    digits: ['4', 'lock-closed-outline', '3'],
    title: 'Access denied',
    text: 'You do not have permission to open this page. If you think this is a mistake, log in with the right account or contact us.',
  },
  500: {
    digits: ['5', 'construct-outline', '0'],
    title: 'Something went wrong on our side',
    text: 'We could not complete this request. Please try again in a minute.',
  },
};

/** code: 403 | 500.  retry: show "Try again" (reloads the page).  login: show a "Log in" link. */
export default function ErrorScreen({ code = 500, retry = false, login = false, detail = '' }) {
  const v = VARIANTS[code] || VARIANTS[500];
  const [sent, setSent] = useState(false);

  const report = () => {
    // goes to Admin -> Error report; the address (without ?query) and the page the visitor came from are added
    reportError('server', `A visitor reported the ${code} page`, `${window.location.pathname} from ${document.referrer || 'direct'} ${detail}`);
    setSent(true);
  };

  return (
    <main className="nf-page" role="alert">
      <div className="nf-box">
        <img src="/small-logo.png" alt="PREMium Mind" className="nf-logo" />
        <div className="nf-code" aria-label={`Error ${code}`}>
          <span>{v.digits[0]}</span>
          <span className="nf-zero nf-still" aria-hidden="true">
            <ion-icon name={v.digits[1]}></ion-icon>
          </span>
          <span>{v.digits[2]}</span>
        </div>
        <h1>{v.title}</h1>
        <p>{v.text}</p>

        <div className="nf-actions">
          {retry && (
            <button type="button" className="nf-btn nf-btn-main" onClick={() => window.location.reload()}>
              <ion-icon name="refresh-outline"></ion-icon> Try again
            </button>
          )}
          <a href="/" className={`nf-btn ${retry ? '' : 'nf-btn-main'}`}>
            <ion-icon name="home-outline"></ion-icon> Go to Home
          </a>
          {login && (
            <a href="/login" className="nf-btn">
              <ion-icon name="log-in-outline"></ion-icon> Log in
            </a>
          )}
          <button type="button" className="nf-btn" onClick={report} disabled={sent}>
            <ion-icon name={sent ? 'checkmark-outline' : 'flag-outline'}></ion-icon> {sent ? 'Reported, thank you' : 'Report error'}
          </button>
        </div>
      </div>
    </main>
  );
}
