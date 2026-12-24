/**
 * Shown on a shared link opened in an Android browser: "Open in app". The app understands premiummind://buy?id=…
 * (MainActivity.java). If the app is not installed, the student simply stays on this web page.
 */
import React, { useEffect, useState } from 'react';
import { isNativeApp } from '../lib/session';
import './OpenInApp.css';

export default function OpenInApp({ id }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!/Android/i.test(navigator.userAgent)) return undefined;
    // the app marks itself a moment after the page starts, so look a little later
    const t = setTimeout(() => setShow(!isNativeApp() && !window.PMAppSigner), 1500);
    return () => clearTimeout(t);
  }, []);

  if (!show) return null;
  const fallback = encodeURIComponent(window.location.href);
  const href = `intent://buy?id=${encodeURIComponent(id)}#Intent;scheme=premiummind;package=com.premiummind.app;S.browser_fallback_url=${fallback};end`;

  return (
    <div className="pm-openapp">
      <img src="/small-logo.png?v=2" alt="" />
      <span>Have the PREMium Mind app?</span>
      <a href={href}>Open in app</a>
      <button type="button" onClick={() => setShow(false)} aria-label="Close">
        ✕
      </button>
    </div>
  );
}
