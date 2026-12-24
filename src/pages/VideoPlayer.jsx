import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import LecturePlayer from '../components/LecturePlayer';
import { youtubeId } from '../lib/youtube';
import { goBackOrHome } from '../lib/goBack';
import './Tools.css';
import './VideoPlayer.css';

const KEEP = 'pm_video_id';

/**
 * A page where any YouTube link can be pasted and played with our own buttons (the buttons live in components/LecturePlayer.jsx).
 * Open it as /video?v=<link or id>; the address bar is cleaned at once and the id stays only in this tab.
 */
export default function VideoPlayer() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  // The video is kept in this tab (not in the address bar): a link that was opened as /video?v=... is cleaned at once.
  const [videoId, setVideoId] = useState(() => youtubeId(params.get('v')) || sessionStorage.getItem(KEEP) || '');
  const [text, setText] = useState('');
  const [bad, setBad] = useState(false);

  useEffect(() => {
    if (videoId) sessionStorage.setItem(KEEP, videoId);
    if (params.get('v')) setParams({}, { replace: true });
  }, [videoId]); // eslint-disable-line

  useEffect(() => {
    document.title = 'Video player | PREMium Mind';
  }, []);

  const load = (e) => {
    e.preventDefault();
    const id = youtubeId(text);
    setBad(!id);
    if (id) {
      setVideoId(id);
      setText('');
    }
  };

  return (
    <div className="tl-page tl-home">
      <header className="tl-top tl-dock">
        <button type="button" className="tl-back" aria-label="Back" onClick={() => goBackOrHome(navigate)}>
          <ion-icon name="arrow-back-outline"></ion-icon>
        </button>
        <div>
          <h1>Video player</h1>
          <p>Play a video lecture</p>
        </div>
        <img className="tl-logo" src="/small-logo.png?v=2" alt="" />
      </header>

      <main className="tl-wrap vp-wrap">
        <form className="vp-form" onSubmit={load}>
          <input
            type="text"
            inputMode="url"
            placeholder="Paste the video link"
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-label="Video link"
          />
          <button type="submit">Play</button>
        </form>
        {bad && <p className="vp-msg">That does not look like a valid video link.</p>}

        {videoId && <LecturePlayer videoId={videoId} />}
        {!videoId && !bad && <p className="vp-msg">Paste the video link above and press Play.</p>}
      </main>
    </div>
  );
}
