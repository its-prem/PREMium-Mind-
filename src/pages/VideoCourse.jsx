import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import LecturePlayer from '../components/LecturePlayer';
import { SITE_API } from '../lib/api';
import { goBack } from '../lib/goBack';
import { getPdfSession } from '../lib/session';
import './Tools.css';
import './VideoPlayer.css';
import './VideoCourse.css';

const TABS = [
  { id: 'lectures', label: 'Lectures', icon: 'play-circle-outline' },
  { id: 'notes', label: 'Notes', icon: 'document-text-outline' },
  { id: 'books', label: 'Books', icon: 'book-outline' },
];

const SAVED = (id) => `pm_vc_last_${id}`; // the lecture the student watched last (kept on this device)

const thumb = (id) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;

/**
 * A Video course the student bought  (/course/:id).
 * Every lecture is a row with its picture, number and title. Tapping one opens our own player on top of the list;
 * when a lecture ends, the next one starts. The lectures come from video_lectures.php (buyers only).
 */
export default function VideoCourse() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [state, setState] = useState({ status: 'loading' });
  const [autoPlay, setAutoPlay] = useState(false); // true once the student chose a lecture (the next ones then start by themselves)
  const playerTop = useRef(null);
  const [tab, setTab] = useState('lectures'); // lectures | notes | books

  const load = useCallback(async () => {
    const token = getPdfSession();
    if (!token) {
      navigate('/login', { replace: true });
      return;
    }
    setState({ status: 'loading' });
    try {
      const res = await fetch(`${SITE_API}/video_lectures.php?course_id=${encodeURIComponent(id)}`, { headers: { 'X-PM-Session': token }, cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        navigate('/login', { replace: true });
        return;
      }
      if (data.code === 'app_only') {
        navigate('/app-download?from=gate', { replace: true });
        return;
      }
      if (!res.ok || data.status !== 'success') {
        setState({ status: 'error', code: data.code || '', message: data.message || 'Could not open this course.' });
        return;
      }
      setState({ status: 'ready', title: data.title || 'Video course', lectures: Array.isArray(data.lectures) ? data.lectures : [], resources: Array.isArray(data.resources) ? data.resources : [] });
    } catch {
      setState({ status: 'error', message: 'Could not reach the server. Check your internet and try again.' });
    }
  }, [id, navigate]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    document.title = state.title ? `${state.title} | PREMium Mind` : 'Video course | PREMium Mind';
  }, [state.title]);

  const lectures = state.lectures || [];
  const shownRes = (state.resources || []).filter((r) => (tab === 'books') === (r.type === 'book'));
  const wanted = Number(params.get('l')) || 0; // 1-based lecture number in the address
  const index = wanted >= 1 && wanted <= lectures.length ? wanted - 1 : -1;
  const current = index >= 0 ? lectures[index] : null;
  let last = 0;
  try {
    last = Number(localStorage.getItem(SAVED(id))) || 0;
  } catch {
    /* storage blocked */
  }

  const play = (i, auto = true) => {
    setAutoPlay(auto);
    setParams({ l: String(i + 1) }, { replace: false });
    try {
      localStorage.setItem(SAVED(id), String(i + 1));
    } catch {
      /* storage blocked */
    }
    setTimeout(() => playerTop.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  };
  const next = () => {
    if (index >= 0 && index + 1 < lectures.length) play(index + 1);
  };

  return (
    <div className="tl-page">
      <header className="tl-top">
        <button type="button" className="tl-back" aria-label="Back" onClick={() => goBack(navigate, '/lecture')}>
          <ion-icon name="arrow-back-outline"></ion-icon>
        </button>
        <div className="vc-headtext">
          <h1>{state.title || 'Video course'}</h1>
          <p>{state.status === 'ready' ? `${lectures.length} lecture${lectures.length === 1 ? '' : 's'}` : 'Video course'}</p>
        </div>
        <img className="tl-logo" src="/small-logo.png" alt="" />
      </header>

      <main className="tl-wrap vp-wrap vc-wrap">
        {state.status === 'loading' && (
          <div className="vc-list" aria-busy="true" aria-label="Loading lectures">
            {[0, 1, 2, 3].map((k) => (
              <div className="vc-row vc-skel" key={k}>
                <span className="vc-thumb" />
                <span className="vc-lines">
                  <i />
                  <i />
                </span>
              </div>
            ))}
          </div>
        )}

        {state.status === 'error' && (
          <div className="vc-msg" role="alert">
            <ion-icon name={state.code === 'not_owned' ? 'lock-closed-outline' : 'alert-circle-outline'}></ion-icon>
            <p>{state.message}</p>
            {state.code === 'not_owned' ? (
              <Link className="vc-btn" to="/">
                Go to the store
              </Link>
            ) : (
              <button type="button" className="vc-btn" onClick={load}>
                Try again
              </button>
            )}
          </div>
        )}

        {state.status === 'ready' && (
          <>
            <div ref={playerTop} className="vc-top" />
            <nav className="vc-tabs" role="tablist" aria-label="Course content">
              {TABS.map((t) => (
                <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`vc-tab${tab === t.id ? ' is-on' : ''}`} onClick={() => setTab(t.id)}>
                  <ion-icon name={t.icon}></ion-icon>
                  <span>{t.label}</span>
                  <b>{t.id === 'lectures' ? lectures.length : (state.resources || []).filter((r) => (t.id === 'books') === (r.type === 'book')).length}</b>
                </button>
              ))}
            </nav>
            {tab === 'lectures' && current && (
              <section className="vc-now" aria-label="Now playing">
                <LecturePlayer key={current.id} videoId={current.id} autoPlay={autoPlay} onEnded={next} />
                <div className="vc-nowinfo">
                  <span className="vc-nowno">Lecture {current.n}</span>
                  <h2>{current.title}</h2>
                  <div className="vc-nav">
                    <button type="button" className="vc-btn ghost" onClick={() => play(index - 1)} disabled={index <= 0}>
                      Previous
                    </button>
                    <button type="button" className="vc-btn" onClick={next} disabled={index + 1 >= lectures.length}>
                      Next lecture
                    </button>
                  </div>
                </div>
              </section>
            )}

            {tab === 'lectures' && !current && last >= 1 && last <= lectures.length && (
              <button type="button" className="vc-resume" onClick={() => play(last - 1)}>
                <ion-icon name="play-circle-outline"></ion-icon>
                <span>
                  Continue Lecture {last}
                  <small>{lectures[last - 1].title}</small>
                </span>
              </button>
            )}

            {tab === 'lectures' && <h3 className="vc-listhead">{current ? 'All lectures' : 'Lectures'}</h3>}
            {tab === 'lectures' && <ol className="vc-list">
              {lectures.map((l, i) => (
                <li key={l.n}>
                  <button type="button" className={`vc-row${i === index ? ' is-on' : ''}`} onClick={() => play(i)} aria-current={i === index ? 'true' : undefined}>
                    <span className="vc-thumb">
                      <img src={thumb(l.id)} alt="" loading="lazy" />
                      <span className="vc-play">
                        <ion-icon name={i === index ? 'volume-high-outline' : 'play'}></ion-icon>
                      </span>
                    </span>
                    <span className="vc-text">
                      <span className="vc-no">Lecture {l.n}</span>
                      <span className="vc-title">{l.title}</span>
                      {i === index && <span className="vc-tag">Now playing</span>}
                      {i !== index && last === l.n && <span className="vc-tag soft">Watched last</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ol>}
            {tab !== 'lectures' && (
              <section className="vc-res" aria-label={tab === 'books' ? 'Books' : 'Lecture notes'}>
                {shownRes.length === 0 ? (
                  <p className="vc-empty">{tab === 'books' ? 'No books added yet.' : 'No lecture notes added yet.'}</p>
                ) : (
                  <ul className="vc-reslist">
                    {shownRes.map((r, i) => (
                      <li key={i}>
                        <a className="vc-resrow" href={r.url} target="_blank" rel="noopener noreferrer">
                          <span className={`vc-resico ${r.type === 'book' ? 'is-book' : ''}`}>
                            <ion-icon name={r.type === 'book' ? 'book-outline' : 'document-text-outline'}></ion-icon>
                          </span>
                          <span className="vc-text">
                            <span className="vc-no">{r.type === 'book' ? 'Book' : 'Lecture notes'}</span>
                            <span className="vc-title">{r.title}</span>
                          </span>
                          <ion-icon class="vc-resgo" name="open-outline"></ion-icon>
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
