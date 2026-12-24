import React from 'react';
import './CardIcon.css';

/**
 * The pictures on the store's category cards and the Free Tools cards: small solid objects in the card's own colour (--tint).
 * Classes (CardIcon.css): i-m = main colour with light on top, i-d = its dark side, i-w = white, i-l = lines drawn on the object.
 */
const ART = {
  notes: (
    <>
      <rect className="i-d" x="8" y="9" width="24" height="31" rx="4" transform="rotate(-9 20 24)" />
      <rect className="i-m" x="13" y="7" width="25" height="33" rx="4" />
      <path className="i-l" d="M19 15h13M19 21h13M19 27h8" />
      <path className="i-w" d="m40.5 22.5 3.4 3.4L31.5 38.3 26 40l1.7-5.5z" />
      <path className="i-d" d="m26 40 1.7-5.5 3.8 3.8z" />
    </>
  ),
  ebooks: (
    <>
      <path className="i-d" d="M5 13.5C12 10.5 19 11.5 24 15.5c5-4 12-5 19-2V40c-7-3-14-2-19 1.5C19 38 12 37 5 40z" />
      <path className="i-w" d="M8 10.5c6-2.5 12-1.5 16 2.5v25C20 34.5 14 33.5 8 36z" />
      <path className="i-m" d="M40 10.5c-6-2.5-12-1.5-16 2.5v25c4-3.5 10-4.5 16-2z" />
      <path className="i-t" d="M12.5 17c2.8-.7 5-.3 7.2 1M12.5 23c2.8-.7 5-.3 7.2 1M12.5 29c2.8-.7 5-.3 7.2 1" />
      <path className="i-l" d="M35.5 17c-2.8-.7-5-.3-7.2 1M35.5 23c-2.8-.7-5-.3-7.2 1" />
    </>
  ),
  resume: (
    <>
      <path className="i-s" d="M17.5 14v-3a3.5 3.5 0 0 1 3.5-3.5h6a3.5 3.5 0 0 1 3.5 3.5v3" />
      <rect className="i-d" x="6" y="17" width="36" height="24" rx="6" />
      <path className="i-m" d="M12 13h24a6 6 0 0 1 6 6v5c-5 3.5-11 5-18 5S11 27.5 6 24v-5a6 6 0 0 1 6-6z" />
      <rect className="i-w" x="20.5" y="25" width="7" height="8" rx="2.5" />
    </>
  ),
  important: (
    <>
      <path className="i-d" d="M13 33v10.5L24.5 36z" />
      <rect className="i-m" x="5" y="6" width="38" height="31" rx="11" />
      <path className="i-q" d="M19 17.5c0-3 2.2-5 5-5s5 1.9 5 4.6c0 3.6-4.8 3.9-4.8 7.4" />
      <circle className="i-w" cx="24.2" cy="30.2" r="2.4" />
    </>
  ),
  videos: (
    <>
      <path className="i-s" d="M16 42h16" />
      <rect className="i-d" x="5" y="11" width="38" height="28" rx="7" />
      <rect className="i-m" x="5" y="8" width="38" height="28" rx="7" />
      <path className="i-w" d="M20 16.2c0-1.3 1.4-2.1 2.5-1.4l9 5.7c1.1.7 1.1 2.3 0 3l-9 5.7c-1.1.7-2.5-.1-2.5-1.4z" />
    </>
  ),
  syllabus: (
    <>
      <path className="i-d" d="M12 21v12c0 3.5 5.5 6.5 12 6.5S36 36.5 36 33V21z" />
      <path className="i-m" d="M22.3 8.7 3.8 17.2c-1.4.7-1.4 2.6 0 3.3l18.5 8.7c1.1.5 2.3.5 3.4 0l18.5-8.7c1.4-.7 1.4-2.6 0-3.3L25.7 8.7c-1.1-.5-2.3-.5-3.4 0z" />
      <path className="i-s" d="M24 19l15 3v10" />
      <circle className="i-w" cx="39" cy="35" r="3" />
    </>
  ),
  projects: (
    <>
      <path className="i-d" d="M24 4.5 41 14v20L24 43.5 7 34V14z" />
      <path className="i-m" d="M24 4.5 41 14 24 23.5 7 14z" />
      <path className="i-w" d="M24 23.5 41 14v20L24 43.5z" opacity=".92" />
      <path className="i-t" d="M29.5 27.5l6.5-3.7M29.5 33l6.5-3.7" />
      <path className="i-l" d="M15.5 9.3l17 9.5" />
    </>
  ),
  'mock-tests': (
    <>
      <rect className="i-w" x="19.5" y="3.5" width="9" height="6" rx="2" />
      <path className="i-s" d="m37 11 3 3" />
      <circle className="i-d" cx="24" cy="27.5" r="17" />
      <circle className="i-m" cx="24" cy="26" r="17" />
      <circle className="i-w" cx="24" cy="26" r="11.5" />
      <path className="i-h" d="M24 19v7l5 3.2" />
    </>
  ),
  tools: (
    <>
      <rect className="i-d" x="9" y="7" width="30" height="37" rx="7" />
      <rect className="i-m" x="9" y="4" width="30" height="37" rx="7" />
      <rect className="i-w" x="14" y="9" width="20" height="8" rx="2.5" />
      <path className="i-p" d="M17 23.5h.01M24 23.5h.01M31 23.5h.01M17 29.5h.01M24 29.5h.01M17 35.5h.01M24 35.5h.01" />
      <path className="i-e" d="M31 29.5v6" />
    </>
  ),
  'my-store': (
    <>
      <path className="i-d" d="M5 13a5 5 0 0 1 5-5h8.5c1.5 0 2.9.7 3.8 1.8L24.5 13H38a5 5 0 0 1 5 5v15H5z" />
      <rect className="i-w" x="11" y="12.5" width="26" height="18" rx="3" />
      <path className="i-t" d="M16 16.5h12" />
      <path className="i-m" d="M5 23a4 4 0 0 1 4-4h30a4 4 0 0 1 4 4v13a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5z" />
      <path className="i-l" d="M19 33.5h10" />
    </>
  ),
  // the Free Tools
  cgpa: (
    <>
      <rect className="i-d" x="8" y="8" width="28" height="35" rx="5" />
      <rect className="i-w" x="8" y="5" width="28" height="35" rx="5" />
      <path className="i-t" d="M14 13h16M14 19h9" />
      <path className="i-t" d="M15 33v-4M21 33v-7" />
      <path className="i-d" d="m28 35-2.5 10 6.5-3 6.5 3L36 35z" />
      <circle className="i-m" cx="32" cy="30" r="10" />
      <path className="i-w" d="m32 23.8 1.9 3.9 4.3.6-3.1 3 .7 4.3-3.8-2-3.8 2 .7-4.3-3.1-3 4.3-.6z" />
    </>
  ),
  scientific: (
    <>
      <rect className="i-d" x="8" y="7" width="32" height="37" rx="7" />
      <rect className="i-m" x="8" y="4" width="32" height="37" rx="7" />
      <rect className="i-w" x="12.5" y="8.5" width="23" height="12.5" rx="3" />
      <path className="i-h" d="m16 15.5 2 0 2.2 3 3-7h8.5" />
      <path className="i-p" d="M16.5 27.5h.01M24 27.5h.01M31.5 27.5h.01M16.5 34.5h.01M24 34.5h.01" />
      <path className="i-e" d="M31.5 34.5h.01" />
    </>
  ),
  merge: (
    <>
      <rect className="i-d" x="5" y="6" width="22" height="29" rx="4" transform="rotate(-8 16 20)" />
      <rect className="i-w" x="21" y="6" width="22" height="29" rx="4" transform="rotate(8 32 20)" />
      <rect className="i-m" x="12" y="8" width="24" height="32" rx="4" />
      <path className="i-l" d="M18 15h12M18 21h12" />
      <circle className="i-w" cx="24" cy="36" r="8.5" />
      <path className="i-h" d="M24 32v8M20 36h8" />
    </>
  ),
  split: (
    <>
      <path className="i-m" d="M21 5H11a5 5 0 0 0-5 5v28a5 5 0 0 0 5 5h10z" transform="rotate(-5 14 24)" />
      <path className="i-w" d="M27 5h10a5 5 0 0 1 5 5v28a5 5 0 0 1-5 5H27z" transform="rotate(5 34 24)" />
      <path className="i-l" d="M11 15h5M11 22h5M11 29h5" />
      <path className="i-t" d="M32 15h5M32 22h5M32 29h5" />
      <path className="i-l" d="M24 4v3M24 13v4M24 23v4M24 33v4M24 43v1" />
    </>
  ),
  compress: (
    <>
      <rect className="i-d" x="10" y="8" width="28" height="34" rx="5" />
      <rect className="i-m" x="10" y="5" width="28" height="34" rx="5" />
      <path className="i-s" d="M24 9v8.5m-4.5-4 4.5 4.5 4.5-4.5M24 35v-8.5m-4.5 4L24 26l4.5 4.5" />
      <path className="i-e" d="M16 22h16" />
    </>
  ),
  watermark: (
    <>
      <rect className="i-w" x="5" y="27" width="38" height="17" rx="4.5" />
      <path className="i-t" d="M12 39.5h24" />
      <path className="i-m" d="M24 3a8 8 0 0 1 8 8c0 4-3 5.5-3 9.5V23H19v-2.5C19 16.5 16 15 16 11a8 8 0 0 1 8-8z" />
      <rect className="i-m" x="10" y="21" width="28" height="9" rx="3.5" />
      <rect className="i-d" x="12" y="30" width="24" height="4.5" rx="1.5" />
    </>
  ),
  img2pdf: (
    <>
      <g transform="rotate(-9 18 18)">
        <rect className="i-w" x="4" y="5" width="28" height="24" rx="5" />
        <circle className="i-m" cx="12" cy="13" r="3" />
        <path className="i-d" d="m7 26 7-7 4 3.5 5-6 6 7V25a1.5 1.5 0 0 1-1.5 1.5H8z" />
      </g>
      <path className="i-m" d="M22 17h12l9 9v14a5 5 0 0 1-5 5H22a5 5 0 0 1-5-5V22a5 5 0 0 1 5-5z" />
      <path className="i-d" d="M34 17v6a3 3 0 0 0 3 3h6z" />
      <path className="i-n" d="M21.5 39.5v-8h2a2.3 2.3 0 0 1 0 4.7h-2M28 31.5h1.5a4 4 0 0 1 0 8H28zM35.5 39.5v-8H39M35.5 35.5h3" />
    </>
  ),
  image: (
    <>
      <rect className="i-d" x="5" y="10" width="33" height="30" rx="6" />
      <rect className="i-m" x="5" y="7" width="33" height="30" rx="6" />
      <circle className="i-w" cx="14.5" cy="16" r="3.5" />
      <path className="i-w" d="m9 33 8.5-9 5 4.5 5-6L35 31v.5a2 2 0 0 1-2 2H9.5z" opacity=".95" />
      <circle className="i-w" cx="37" cy="37" r="8.5" />
      <path className="i-h is-thin" d="m33.5 40.5 7-7M36.5 33h4.5v4.5M37.5 41H33v-4.5" />
    </>
  ),
};

export default function CardIcon({ id, name }) {
  const art = ART[id];
  if (!art) return <ion-icon name={name}></ion-icon>;
  return (
    <svg className="ci" viewBox="0 0 48 48" aria-hidden="true" style={{ '--main': `url(#ci-${id})` }}>
      <linearGradient id={`ci-${id}`} x1="0" y1="0" x2="0" y2="1">
        <stop className="i-top" offset="0" />
        <stop className="i-end" offset="1" />
      </linearGradient>
      {art}
    </svg>
  );
}
