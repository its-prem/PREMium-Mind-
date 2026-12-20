/** Share button of a product card: sends the card's own link (/p/<id>). */
import React, { useState } from 'react';
import './ShareButton.css';

export default function ShareButton({ id, title }) {
  const [copied, setCopied] = useState(false);

  const share = async () => {
    const url = `${window.location.origin}/p/${id}`;
    if (navigator.share) {
      try {
        await navigator.share({ title, text: title, url });
        return;
      } catch (e) {
        if (e?.name === 'AbortError') return; // the student closed the share sheet
      }
    }
    // no share sheet (computer, the Android app): copy the link
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copy this link', url);
    }
  };

  return (
    <button type="button" className="pm-share-btn" onClick={share} aria-label={`Share ${title}`} title="Share">
      {copied ? (
        <span>Link copied</span>
      ) : (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="18" cy="5" r="3" />
          <circle cx="6" cy="12" r="3" />
          <circle cx="18" cy="19" r="3" />
          <path d="M8.6 10.5l6.8-4M8.6 13.5l6.8 4" />
        </svg>
      )}
    </button>
  );
}
