/** If a page crashes, the visitor sees a message (not a white screen) and the admin gets a report. */
import React from 'react';
import { reportError } from '../lib/errorReport';
import './ErrorBoundary.css';

// after a new version is uploaded an open page can ask for a file that is gone: one reload fixes that
const OLD_FILE = /dynamically imported module|Importing a module script failed|Loading chunk|preload CSS/i;
const RELOAD_KEY = 'pm_reload_for_update';

export default class ErrorBoundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    const message = error?.message || String(error);
    if (OLD_FILE.test(message)) {
      try {
        if (Date.now() - Number(sessionStorage.getItem(RELOAD_KEY) || 0) > 60000) {
          sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
          window.location.reload();
          return;
        }
      } catch {
        /* storage blocked: show the message */
      }
      reportError('load', 'A page could not be opened', message);
      return;
    }
    reportError('crash', message, error?.stack || '');
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="eb-page" role="alert">
        <div>
          <h1>Something went wrong</h1>
          <p>This page could not be shown. Please reload.</p>
          <button type="button" onClick={() => window.location.reload()}>Reload</button>
          <a href="/">Go to Home</a>
        </div>
      </main>
    );
  }
}
