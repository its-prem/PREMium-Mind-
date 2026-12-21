import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { formatTime, loadYouTubeApi, videoKey } from '../lib/youtube';
import { goBackOrHome } from '../lib/goBack';
import './Tools.css';
import './VideoPlayer.css';

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const KEEP = 'pm_video_id';
const QUALITY_NAMES = { highres: '4K', hd2160: '4K', hd1440: '1440p', hd1080: '1080p', hd720: '720p', large: '480p', medium: '360p', small: '240p', tiny: '144p' };
const QUALITY_FALLBACK = ['hd1080', 'hd720', 'large', 'medium', 'small', 'tiny'];
const TAP_GAP = 280; // ms: a second tap inside this time is a double tap
const SEEK_STEP = 10;
const ERRORS = {
  2: 'This link is not a valid video.',
  5: 'This video cannot be played here.',
  100: 'This video was removed or is private.',
  101: 'The owner of this video does not allow it to be played on other websites.',
  150: 'The owner of this video does not allow it to be played on other websites.',
};

/**
 * Plays a video inside our own page with our own buttons (play, +-10 seconds, seek bar, speed, volume, full screen).
 * The picture and sound come from the video host's player (the IFrame Player API); nothing is downloaded.
 * Open it as /video?v=<link or id>; the address bar is cleaned at once and the id stays only in this tab.
 */
export default function VideoPlayer() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  // The video is kept in this tab (not in the address bar): a link that was opened as /video?v=... is cleaned at once.
  const [videoId, setVideoId] = useState(() => videoKey(params.get('v')) || sessionStorage.getItem(KEEP) || '');
  const isDrive = videoId.startsWith('d:'); // a Google Drive file: played by a plain video element, our buttons work the same (no quality list)
  const [text, setText] = useState('');
  const [bad, setBad] = useState(false);

  useEffect(() => {
    if (videoId) sessionStorage.setItem(KEEP, videoId);
    if (params.get('v')) setParams({}, { replace: true });
  }, [videoId]); // eslint-disable-line

  const stage = useRef(null);
  const holder = useRef(null);
  const player = useRef(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false); // our own cover picture is shown until the first play
  const [now, setNow] = useState(0);
  const [length, setLength] = useState(0);
  const [seeking, setSeeking] = useState(null); // seconds while the thumb is dragged
  const [speed, setSpeed] = useState(1);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState('');
  const [menu, setMenu] = useState(''); // '' | 'speed' | 'quality'
  const [levels, setLevels] = useState([]);
  const [quality, setQuality] = useState('auto');
  const [full, setFull] = useState(false); // our box is in full screen
  const [idle, setIdle] = useState(false); // in full screen the buttons hide after a few seconds
  const [fallback, setFallback] = useState(false); // a Drive file that cannot be played directly is shown in Drive's own player
  const [flash, setFlash] = useState(null); // { side, key } the +10 / -10 hint on the picture
  const tap = useRef({ timer: 0, at: 0, lastSeek: 0, jumpedAt: 0, target: 0 });

  useEffect(() => {
    document.title = 'Video player | PREMium Mind';
  }, []);

  // (re)create the player when the video changes
  useEffect(() => {
    if (!videoId) return undefined;
    let gone = false;
    if (videoId.startsWith('d:')) {
      setFallback(false);
      setReady(false);
      setError('');
      setNow(0);
      setLength(0);
      setPlaying(false);
      setStarted(false);
      setLevels([]);
      setSpeed(1);
      setMenu('');
      // Google refuses the plain download link for a video on another website (403), so the file is asked from the Drive API
      // with a browser key that only works on our own site (set as VITE_DRIVE_API_KEY). Without a key, or when the API
      // refuses, the file is shown in Drive's own player.
      const key = import.meta.env.VITE_DRIVE_API_KEY;
      if (!key) {
        setFallback(true);
        return () => {
          gone = true;
        };
      }
      const v = document.createElement('video');
      v.src = `https://www.googleapis.com/drive/v3/files/${videoId.slice(2)}?alt=media&key=${encodeURIComponent(key)}`;
      v.crossOrigin = 'anonymous';
      v.preload = 'metadata';
      v.playsInline = true;
      v.disablePictureInPicture = true;
      v.setAttribute('controlslist', 'nodownload noremoteplayback');
      v.addEventListener('contextmenu', (e) => e.preventDefault());
      v.addEventListener('loadedmetadata', () => {
        if (gone) return;
        setError('');
        setLength(Number.isFinite(v.duration) ? v.duration : 0);
        setMuted(v.muted);
        setReady(true);
      });
      v.addEventListener('durationchange', () => !gone && Number.isFinite(v.duration) && setLength(v.duration));
      v.addEventListener('play', () => {
        if (gone) return;
        setPlaying(true);
        setStarted(true);
      });
      v.addEventListener('pause', () => !gone && setPlaying(false));
      v.addEventListener('ended', () => !gone && setPlaying(false));
      // the file could not be played directly: show it in Drive's own player instead of an error
      v.addEventListener('error', () => !gone && setFallback(true));
      holder.current.replaceChildren(v);
      // the same method names as the YouTube player, so the buttons below work for both
      player.current = {
        getPlayerState: () => (v.paused ? 2 : 1),
        playVideo: () => v.play().catch(() => {}),
        pauseVideo: () => v.pause(),
        getCurrentTime: () => v.currentTime,
        getDuration: () => (Number.isFinite(v.duration) ? v.duration : 0),
        seekTo: (t) => {
          v.currentTime = t;
        },
        setPlaybackRate: (r) => {
          v.playbackRate = r;
        },
        isMuted: () => v.muted,
        mute: () => {
          v.muted = true;
        },
        unMute: () => {
          v.muted = false;
        },
        destroy: () => {
          v.pause();
          v.removeAttribute('src');
          v.load();
        },
      };
      return () => {
        gone = true;
        try {
          player.current?.destroy();
        } catch {
          /* already gone */
        }
        player.current = null;
      };
    }
    setReady(false);
    setError('');
    setNow(0);
    setLength(0);
    setPlaying(false);
    setStarted(false);
    setFallback(false);
    setLevels([]);
    setQuality('auto');
    setSpeed(1);
    setMenu('');
    loadYouTubeApi()
      .then((YT) => {
        if (gone || !holder.current) return;
        const slot = document.createElement('div');
        holder.current.replaceChildren(slot);
        player.current = new YT.Player(slot, {
          host: 'https://www.youtube-nocookie.com',
          videoId,
          width: '100%',
          height: '100%',
          playerVars: { controls: 0, rel: 0, modestbranding: 1, playsinline: 1, fs: 0, iv_load_policy: 3, disablekb: 1 },
          events: {
            onReady: (e) => {
              if (gone) return;
              const frame = e.target.getIframe && e.target.getIframe();
              if (frame) frame.title = 'Video';
              setLength(e.target.getDuration() || 0);
              setMuted(e.target.isMuted());
              setReady(true);
            },
            onStateChange: (e) => {
              if (gone) return;
              setPlaying(e.data === 1 || e.data === 3);
              if (e.data === 1) {
                setStarted(true);
                const list = (e.target.getAvailableQualityLevels && e.target.getAvailableQualityLevels()) || [];
                setLevels(list.filter((q) => QUALITY_NAMES[q]));
              }
              if (e.data === 1 || e.data === 5) setLength(e.target.getDuration() || 0);
            },
            onError: (e) => !gone && setError(ERRORS[e.data] || 'This video could not be played.'),
          },
        });
      })
      .catch((err) => !gone && setError(err.message));
    return () => {
      gone = true;
      try {
        player.current?.destroy();
      } catch {
        /* already gone */
      }
      player.current = null;
    };
  }, [videoId]);

  // the position moves while the video plays
  useEffect(() => {
    if (!ready) return undefined;
    const id = setInterval(() => {
      const p = player.current;
      if (p && typeof p.getCurrentTime === 'function') setNow(p.getCurrentTime() || 0);
    }, 250);
    return () => clearInterval(id);
  }, [ready]);

  const act = useCallback((fn) => {
    const p = player.current;
    if (p) fn(p);
  }, []);

  const toggle = () => act((p) => (p.getPlayerState() === 1 ? p.pauseVideo() : p.playVideo()));
  // quick repeated jumps build on the place we jumped to (the player reports the new time only a moment later)
  const jump = (by) =>
    act((p) => {
      const t = tap.current;
      const from = Date.now() - t.jumpedAt < 1200 ? t.target : p.getCurrentTime();
      t.target = Math.max(0, Math.min(length || Infinity, from + by));
      t.jumpedAt = Date.now();
      p.seekTo(t.target, true);
    });
  const pickSpeed = (s) => {
    setSpeed(s);
    setMenu('');
    act((p) => p.setPlaybackRate(s));
  };
  const pickQuality = (q) => {
    setQuality(q);
    setMenu('');
    act((p) => {
      const t = p.getCurrentTime();
      if (p.setPlaybackQualityRange) p.setPlaybackQualityRange(q === 'auto' ? 'tiny' : q, q === 'auto' ? 'highres' : q);
      p.setPlaybackQuality(q === 'auto' ? 'default' : q);
      p.seekTo(t, true); // the player applies a new quality on the next buffer
    });
  };
  const shownLevels = levels.length ? levels : QUALITY_FALLBACK;

  // our own gestures on the picture: one tap = play / pause, double tap on the left / right side = -10 / +10 seconds,
  // more quick taps on the same side keep jumping, double tap in the middle = full screen
  const onPicture = (e) => {
    setMenu('');
    setIdle(false);
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const side = x < 0.35 ? -1 : x > 0.65 ? 1 : 0;
    const t = tap.current;
    const now = Date.now();
    const quick = now - t.at < TAP_GAP;
    const chained = side !== 0 && now - t.lastSeek < 900;
    clearTimeout(t.timer);
    if (side !== 0 && (quick || chained)) {
      jump(side * SEEK_STEP);
      t.lastSeek = now;
      t.at = 0;
      setFlash({ side, key: now });
      return;
    }
    if (side === 0 && quick) {
      t.at = 0;
      fullscreen();
      return;
    }
    t.at = now;
    t.timer = setTimeout(toggle, TAP_GAP);
  };
  useEffect(() => () => clearTimeout(tap.current.timer), []);
  useEffect(() => {
    if (!flash) return undefined;
    const id = setTimeout(() => setFlash(null), 650);
    return () => clearTimeout(id);
  }, [flash]);
  const toggleMute = () =>
    act((p) => {
      if (p.isMuted()) p.unMute();
      else p.mute();
      setMuted(p.isMuted());
    });
  const fullscreen = () => {
    const el = stage.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen();
      return;
    }
    const open = el.requestFullscreen ? el.requestFullscreen() : null;
    // a phone is turned to the side for a video
    if (open && open.then && window.screen.orientation && window.screen.orientation.lock) {
      open.then(() => window.screen.orientation.lock('landscape')).catch(() => {});
    }
  };
  useEffect(() => {
    const on = () => {
      const f = document.fullscreenElement === stage.current;
      setFull(f);
      setIdle(false);
      if (!f && window.screen.orientation && window.screen.orientation.unlock) {
        try {
          window.screen.orientation.unlock();
        } catch {
          /* not supported */
        }
      }
    };
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  // in full screen the buttons fade out 3 seconds after the last touch while the video plays
  const [poked, setPoked] = useState(0);
  const lastPoke = useRef(0);
  const poke = useCallback(() => {
    const t = Date.now();
    if (t - lastPoke.current < 400) return; // pointer moves come very often
    lastPoke.current = t;
    setIdle(false);
    setPoked((n) => n + 1);
  }, []);
  useEffect(() => {
    if (!full || !playing || idle || menu) return undefined;
    const id = setTimeout(() => setIdle(true), 3000);
    return () => clearTimeout(id);
  }, [full, playing, idle, menu, poked]);

  const load = (e) => {
    e.preventDefault();
    const id = videoKey(text);
    setBad(!id);
    if (id) {
      setVideoId(id);
      setText('');
    }
  };

  const shown = seeking ?? now;

  return (
    <div className="tl-page">
      <header className="tl-top">
        <button type="button" className="tl-back" aria-label="Back" onClick={() => goBackOrHome(navigate)}>
          <ion-icon name="arrow-back-outline"></ion-icon>
        </button>
        <div>
          <h1>Video player</h1>
          <p>Play a video lecture</p>
        </div>
        <img className="tl-logo" src="/small-logo.png" alt="" />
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

        {videoId && (
          <div className={`vp-stage${full ? ' is-full' : ''}${full && idle ? ' is-idle' : ''}`} ref={stage} onPointerMove={poke} onPointerDown={poke}>
            <div className="vp-screen">
              <div className={isDrive ? 'vp-frame is-own' : 'vp-frame'} ref={holder} />
              {isDrive && fallback && (
                <iframe
                  className="vp-drive"
                  title="Video"
                  src={`https://drive.google.com/file/d/${videoId.slice(2)}/preview`}
                  allow="autoplay; fullscreen"
                  allowFullScreen
                />
              )}
              {/* our own layer on the picture: taps and double taps (see onPicture); the host's right-click menu is not offered */}
              {!(isDrive && fallback) && <div className="vp-hit" onClick={onPicture} onContextMenu={(e) => e.preventDefault()} />}
              {flash && (
                <div key={flash.key} className={`vp-flash ${flash.side < 0 ? 'is-left' : 'is-right'}`}>
                  {flash.side < 0 ? '-' : '+'}
                  {SEEK_STEP} sec
                </div>
              )}
              {!started && !(isDrive && fallback) && (
                <button type="button" className="vp-cover" onClick={toggle} disabled={!ready} aria-label="Play video">
                  {!isDrive && <img src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`} alt="" />}
                  <span className="vp-cover-play">
                    <ion-icon name="play"></ion-icon>
                  </span>
                </button>
              )}
              {!ready && !error && !(isDrive && fallback) && <div className="vp-wait">Loading video...</div>}
              {error && <div className="vp-wait vp-error">{error}</div>}
            </div>

            {isDrive && fallback && <p className="vp-note">This file plays in its own player. If it does not start, the file may not be shared as "Anyone with the link".</p>}
            {!(isDrive && fallback) && (
            <div className="vp-bar" aria-label="Video controls">
              <div className="vp-timeline">
                <span className="vp-time">
                  {formatTime(shown)} / {formatTime(length)}
                </span>
              </div>
              <input
                className="vp-seek"
                type="range"
                min="0"
                max={length || 0}
                step="0.5"
                value={Math.min(shown, length || 0)}
                disabled={!ready || !length}
                aria-label="Seek"
                style={{ '--vp-done': `${length ? (shown / length) * 100 : 0}%` }}
                onChange={(e) => setSeeking(Number(e.target.value))}
                onPointerUp={() => {
                  if (seeking !== null) act((p) => p.seekTo(seeking, true));
                  setSeeking(null);
                }}
                onTouchEnd={() => {
                  if (seeking !== null) act((p) => p.seekTo(seeking, true));
                  setSeeking(null);
                }}
                onKeyUp={() => {
                  if (seeking !== null) act((p) => p.seekTo(seeking, true));
                  setSeeking(null);
                }}
              />
              <div className="vp-row">
                <button type="button" className="vp-icon" onClick={() => jump(-10)} disabled={!ready} aria-label="Back 10 seconds">
                  <ion-icon name="play-back-outline"></ion-icon>
                </button>
                <button type="button" className="vp-play" onClick={toggle} disabled={!ready} aria-label={playing ? 'Pause' : 'Play'}>
                  <ion-icon name={playing ? 'pause' : 'play'}></ion-icon>
                </button>
                <button type="button" className="vp-icon" onClick={() => jump(10)} disabled={!ready} aria-label="Forward 10 seconds">
                  <ion-icon name="play-forward-outline"></ion-icon>
                </button>
                <span className="vp-grow" />
                {!isDrive && (
                <button type="button" className="vp-chip" onClick={() => setMenu(menu === 'quality' ? '' : 'quality')} disabled={!ready} aria-label="Quality" aria-expanded={menu === 'quality'}>
                  {quality === 'auto' ? 'Auto' : QUALITY_NAMES[quality]}
                </button>
                )}
                <button type="button" className="vp-chip" onClick={() => setMenu(menu === 'speed' ? '' : 'speed')} disabled={!ready} aria-label="Speed" aria-expanded={menu === 'speed'}>
                  {speed}x
                </button>
                <button type="button" className="vp-icon" onClick={toggleMute} disabled={!ready} aria-label={muted ? 'Unmute' : 'Mute'}>
                  <ion-icon name={muted ? 'volume-mute-outline' : 'volume-high-outline'}></ion-icon>
                </button>
                <button type="button" className="vp-icon" onClick={fullscreen} aria-label="Full screen">
                  <ion-icon name="expand-outline"></ion-icon>
                </button>
              </div>
              {menu && (
                <div className="vp-menu" role="menu" aria-label={menu === 'speed' ? 'Speed' : 'Quality'}>
                  <p>{menu === 'speed' ? 'Speed' : 'Quality'}</p>
                  {menu === 'speed'
                    ? SPEEDS.map((s) => (
                        <button key={s} type="button" role="menuitemradio" aria-checked={s === speed} className={s === speed ? 'is-on' : ''} onClick={() => pickSpeed(s)}>
                          {s === 1 ? 'Normal' : `${s}x`}
                        </button>
                      ))
                    : ['auto', ...shownLevels].map((q) => (
                        <button key={q} type="button" role="menuitemradio" aria-checked={q === quality} className={q === quality ? 'is-on' : ''} onClick={() => pickQuality(q)}>
                          {q === 'auto' ? 'Auto' : QUALITY_NAMES[q]}
                        </button>
                      ))}
                </div>
              )}
            </div>
            )}
          </div>
        )}
        {!videoId && !bad && <p className="vp-msg">Paste the video link above and press Play.</p>}
      </main>
    </div>
  );
}
