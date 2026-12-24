/**
 * The loading screen (styles: public/splash.css). index.html holds a plain copy of the same markup.
 * With children (a message or a button) they are shown under the name; `busy={false}` hides the moving bar.
 */
import React from 'react';

export default function Splash({ children, busy = true, className = '' }) {
  return (
    <div className={`pm-splash ${className}`} role="status">
      <div className="pm-splash-mark">
        <span>
          <img src="/small-logo.png?v=2" alt="" />
        </span>
      </div>
      <strong>
        PREM<b>ium</b> Mind
      </strong>
      <small>Wisdom on Demand</small>
      {busy && <i className="pm-splash-bar" aria-hidden="true" />}
      {children}
    </div>
  );
}
