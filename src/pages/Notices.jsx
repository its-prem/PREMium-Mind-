/** All JUT notices. PDFs and images open inside the app; forms and other sites open as normal links. */
import React, { Suspense, lazy, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { noticeDate, noticeFileUrl, useJutNotices } from '../lib/jutNotices';
import { goBackOrHome } from '../lib/goBack';
import NoticeAlerts from '../components/NoticeAlerts';
import './Tools.css';
import './Notices.css';

const SyllabusViewer = lazy(() => import('./SyllabusViewer')); // the same full screen reader
const JUT_PAGE = 'https://jutranchi.ac.in/?page_id=1113';
const KIND = {
  pdf: ['document-text-outline', 'PDF'],
  drive: ['logo-google', 'Drive file'],
  image: ['image-outline', 'Photo'],
  link: ['open-outline', 'Website'],
};
// dated within the last two weeks
const isNew = (d) => !!d && Date.now() - new Date(`${d}T00:00:00`).getTime() < 14 * 86400000;
export default function Notices() {
  const navigate = useNavigate();
  const { latest, archive, state } = useJutNotices();
  const [tab, setTab] = useState('latest');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(null); // { name, file | drive | image }
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    document.title = 'JUT Notices | PREMium Mind';
    window.scrollTo(0, 0);
  }, []);

  const list = (tab === 'latest' ? latest : archive).filter((n) => n.title.toLowerCase().includes(query.trim().toLowerCase()));

  const view = async (n) => {
    if (busy) return;
    const name = n.title;
    if (n.type === 'image') {
      setOpen({ name, image: n.url });
      return;
    }
    if (n.type === 'link') {
      window.open(n.url, '_blank', 'noopener,noreferrer');
      return;
    }
    setBusy(n.key);
    setError('');
    try {
      const res = await fetch(noticeFileUrl(n.key), { mode: 'cors', credentials: 'omit' });
      if (!res.ok) throw new Error('failed');
      setOpen({ name, file: await res.blob() });
    } catch {
      if (n.drive) setOpen({ name, drive: n.drive });
      else setError('Could not open this PDF right now. Check your internet and try again.');
    }
    setBusy('');
  };

  return (
    <div className="tl-page jn-page">
      <header className="tl-top">
        <button type="button" className="tl-back" aria-label="Back" onClick={() => goBackOrHome(navigate)}>
          <ion-icon name="arrow-back-outline"></ion-icon>
        </button>
        <div>
          <h1>Notices</h1>
          <p>From JUT</p>
        </div>
        <img className="jn-brand" src="/PM-LOGO-TEXT.png" alt="PREMium Mind" />
      </header>

      <main className="tl-wrap">
        <section className="jn-hero">
          <img src="/jut-logo.png" alt="" width="66" height="66" />
          <div>
            <b>Jharkhand University of Technology</b>
            <small>{latest[0]?.date ? `Last notice on ${noticeDate(latest[0].date)}` : 'Ranchi'}</small>
          </div>
        </section>

        <NoticeAlerts />

        <label className="jn-search">
          <ion-icon name="search-outline"></ion-icon>
          <input type="search" placeholder="Search notices" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>

        <div className="jn-tabs">
          {[['latest', 'Latest', latest.length], ['archive', 'Archive', archive.length]].map(([id, label, count]) => (
            <button key={id} type="button" className={tab === id ? 'is-on' : ''} onClick={() => setTab(id)}>
              {label}
              <i>{count}</i>
            </button>
          ))}
        </div>

        {error && <p className="jn-error">{error}</p>}

        <div className="jn-list" key={tab}>
          {list.map((n, index) => {
            const [icon, kind] = KIND[n.type];
            return (
              <button
                key={`${n.key}-${n.title}`}
                type="button"
                className={`jn-item is-${n.type}`}
                style={{ '--i': Math.min(index, 8) }}
                onClick={() => view(n)}
              >
                <span className="jn-date">
                  {n.date ? (
                    <>
                      <b>{Number(n.date.slice(8))}</b>
                      <small>{new Date(`${n.date}T00:00:00`).toLocaleDateString('en-IN', { month: 'short' })}</small>
                      <em>{n.date.slice(0, 4)}</em>
                    </>
                  ) : (
                    <ion-icon name={icon}></ion-icon>
                  )}
                </span>
                <span className="jn-main">
                  <span className="jn-title">{n.title}</span>
                  <span className="jn-foot">
                    <span className="jn-kind">
                      <ion-icon name={icon}></ion-icon>
                      {busy === n.key ? 'Opening…' : kind}
                    </span>
                    {isNew(n.date) && <span className="jn-new">New</span>}
                    <span className="jn-arrow">
                      <ion-icon name="chevron-forward-outline"></ion-icon>
                    </span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {!list.length && (
          <p className="jn-empty">{state === 'loading' ? 'Loading notices…' : state === 'error' ? 'Could not load the notices.' : 'No notice found.'}</p>
        )}
        <a className="jn-source" href={JUT_PAGE} target="_blank" rel="noopener noreferrer">
          Source: jutranchi.ac.in
        </a>
      </main>

      {open && (
        <Suspense fallback={null}>
          <SyllabusViewer name={open.name} file={open.file} driveId={open.drive} image={open.image} backLabel="Notices" onClose={() => setOpen(null)} />
        </Suspense>
      )}
    </div>
  );
}
