/** All JUT notices. PDFs and images open inside the app; forms and other sites open as normal links. */
import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { noticeDate, noticeFileUrl, ownFileUrl, useJutNotices, useOlderNotices, useOwnNotices } from '../lib/jutNotices';
import { goBackOrHome } from '../lib/goBack';
import NoticeAlerts from '../components/NoticeAlerts';
import './Tools.css';
import './Notices.css';

const PdfViewer = lazy(() => import('../tools/PdfViewer')); // the full screen viewer of the Free Tools
const JUT_PAGE = 'https://jutranchi.ac.in/?page_id=1113';
const KIND = {
  pdf: ['document-text-outline', 'PDF'],
  drive: ['logo-google', 'Drive file'],
  image: ['image-outline', 'Photo'],
  link: ['open-outline', 'Website'],
  text: ['notifications-outline', 'Notice'],
};
// dated within the last two weeks
const isNew = (d) => !!d && Date.now() - new Date(`${d}T00:00:00`).getTime() < 14 * 86400000;
// older notices carry no date, only the month in the address of the file (…/uploads/2026/04/…)
const uploadedIn = (url) => {
  const m = url.match(/\/uploads\/(\d{4})\/(\d{2})\//);
  return m ? { month: new Date(Number(m[1]), Number(m[2]) - 1, 1).toLocaleDateString('en-IN', { month: 'short' }), year: m[1] } : null;
};

// the whole file, telling how much has come (a scan of 2 MB takes a while on a slow phone network)
async function download(res, onPart) {
  const size = Number(res.headers.get('content-length'));
  if (!size || !res.body) return res.blob();
  const reader = res.body.getReader();
  const parts = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    onPart(Math.min(99, Math.round((got / size) * 100)));
  }
  return new Blob(parts, { type: res.headers.get('content-type') || 'application/pdf' });
}

export default function Notices() {
  const navigate = useNavigate();
  const { latest, archive, state } = useJutNotices();
  const older = useOlderNotices();
  const own = useOwnNotices();
  const [tab, setTab] = useState('latest');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(null); // { name, file | drive | image }
  const [busy, setBusy] = useState('');
  const [part, setPart] = useState(0); // how much of it has come, in percent
  const [error, setError] = useState('');
  const close = useCallback(() => setOpen(null), []);

  useEffect(() => {
    document.title = 'JUT Notices | PREMium Mind';
    window.scrollTo(0, 0);
  }, []);

  // "Latest" goes on back in time with JUT's earlier uploads, newest first
  const all = [...own, ...latest, ...older.items.filter((a) => !latest.some((n) => n.key === a.key))].sort((a, b) => b.date.localeCompare(a.date));
  const list = (tab === 'latest' ? all : archive).filter((n) => n.title.toLowerCase().includes(query.trim().toLowerCase()));

  const view = async (n) => {
    if (busy) return;
    const name = n.title;
    // your own notice with only a message: it opens and closes in the list itself
    if (n.type === 'text') return;
    if (n.own && n.type === 'image') {
      setOpen({ name, image: ownFileUrl(n.key) });
      return;
    }
    if (n.type === 'image') {
      setOpen({ name, image: n.url });
      return;
    }
    if (n.type === 'link') {
      window.open(n.url, '_blank', 'noopener,noreferrer');
      return;
    }
    setPart(0);
    setBusy(n.key);
    setError('');
    try {
      const res = await fetch(n.own ? ownFileUrl(n.key) : noticeFileUrl(n.key, n.page), { mode: 'cors', credentials: 'omit' });
      if (!res.ok) throw new Error('failed');
      setOpen({ id: n.key, name, file: await download(res, setPart) });
    } catch {
      if (n.drive) setOpen({ name, drive: n.drive });
      else setError('Could not open this PDF right now. Check your internet and try again.');
    }
    setBusy('');
  };

  return (
    <div className="tl-page tl-home jn-page">
      <header className="tl-top tl-dock">
        <button type="button" className="tl-back" aria-label="Back" onClick={() => goBackOrHome(navigate)}>
          <ion-icon name="arrow-back-outline"></ion-icon>
        </button>
        <div>
          <h1>Notices</h1>
          <p>PREMium Mind and JUT</p>
        </div>
        <img className="tl-logo" src="/small-logo.png?v=2" alt="PREMium Mind" />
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
          {[['latest', 'Latest', 0], ['archive', 'Archive', archive.length]].map(([id, label, count]) => (
            <button key={id} type="button" className={tab === id ? 'is-on' : ''} onClick={() => setTab(id)}>
              {label}
              {count > 0 && <i>{count}</i>}
            </button>
          ))}
        </div>

        {error && <p className="jn-error">{error}</p>}

        <div className="jn-list" key={tab}>
          {list.map((n, index) => {
            const [icon, kind] = KIND[n.type];
            const when = n.date ? null : uploadedIn(n.url);
            return (
              <React.Fragment key={`${n.key}-${n.title}`}>
                <button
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
                    ) : when ? (
                      <>
                        <small>{when.month}</small>
                        <em>{when.year}</em>
                      </>
                    ) : (
                      <ion-icon name={icon}></ion-icon>
                    )}
                  </span>
                  <span className="jn-main">
                    <span className="jn-title">{n.title}</span>
                    {n.text && <span className="jn-text">{n.text}</span>}
                    <span className="jn-foot">
                      <span className="jn-kind">
                        <ion-icon name={icon}></ion-icon>
                        {busy === n.key ? `Opening${part ? ` ${part}%` : '…'}` : kind}
                        {n.own && ' | PREMium Mind'}
                      </span>
                      {isNew(n.date) && <span className="jn-new">New</span>}
                      <span className="jn-arrow">
                        <ion-icon name="chevron-forward-outline"></ion-icon>
                      </span>
                    </span>
                  </span>
                </button>
              </React.Fragment>
            );
          })}
        </div>

        {tab === 'latest' && older.failed && <p className="jn-empty">Could not load older notices.</p>}
        {tab === 'latest' && (older.more || older.busy) && (
          <button type="button" className="jn-more" disabled={older.busy} onClick={older.loadMore}>
            {older.busy ? 'Loading…' : 'Show older notices'}
          </button>
        )}

        {!list.length && (
          <p className="jn-empty">{state === 'loading' ? 'Loading notices…' : state === 'error' ? 'Could not load the notices.' : 'No notice found.'}</p>
        )}
        <a className="jn-source" href={JUT_PAGE} target="_blank" rel="noopener noreferrer">
          Source: jutranchi.ac.in
        </a>
      </main>

      {open && (
        <Suspense fallback={null}>
          <PdfViewer name={open.name} file={open.file} driveId={open.drive} image={open.image} placeId={open.id && `notice-${open.id}`} noSave onClose={close} />
        </Suspense>
      )}
    </div>
  );
}
