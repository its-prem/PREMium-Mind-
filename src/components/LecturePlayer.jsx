/**
 * The video box: our own picture cover, buttons, seek bar, speed / quality lists, gestures and full screen, around the video host's
 * player (the IFrame Player API; nothing is downloaded). Used by the Video player page (/video) and by the lecture pages of a
 * Video course.
 *
 *   <LecturePlayer videoId="<11 letters>" autoPlay onEnded={() => ...} />
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { formatTime, loadYouTubeApi } from '../lib/youtube';
import '../pages/VideoPlayer.css';

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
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

export default function LecturePlayer({ videoId, autoPlay = false, onEnded }) {
  const endedRef = useRef(onEnded);
  endedRef.current = onEnded;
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
  const [fake, setFake] = useState(false); // "full screen" made by our own page (the phone / app does not give a real one)
  const fullRef = useRef(false);
  const fakeRef = useRef(false);
  fullRef.current = full;
  fakeRef.current = fake;
  const [idle, setIdle] = useState(false); // in full screen the buttons hide after a few seconds
  const [center, setCenter] = useState(false); // the round Pause / Play button in the middle of the picture (shown by a tap)
  const [flash, setFlash] = useState(null); // { side, key } the +10 / -10 hint on the picture
  const tap = useRef({ timer: 0, at: 0, lastSeek: 0, jumpedAt: 0, target: 0 });

  // (re)create the player when the video changes
  useEffect(() => {
    if (!videoId) return undefined;
    let gone = false;
    setReady(false);
    setError('');
    setNow(0);
    setLength(0);
    setPlaying(false);
    setStarted(false);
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
              if (autoPlay) e.target.playVideo(); // the next lecture of a course starts by itself
            },
            onStateChange: (e) => {
              if (gone) return;
              setPlaying(e.data === 1 || e.data === 3);
              if (e.data === 0 && endedRef.current) endedRef.current(); // the video finished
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

  // our own gestures on the picture (like the YouTube phone app): a single tap does NOT pause (only the Pause button does),
  // double tap on the left / right side = -10 / +10 seconds, more quick taps on the same side keep jumping,
  // double tap in the middle = full screen, swipe up = full screen (turned to the side), swipe down = leave full screen
  const swipe = useRef({ x: 0, y: 0, done: false });
  // the pointer in the picture's own directions: when our own full screen is turned to the side on a phone held upright,
  // the picture's right is the screen's down and its up is the screen's right
  const turned = () => fakeRef.current && window.matchMedia && window.matchMedia('(orientation: portrait)').matches;
  const local = (x, y) => (turned() ? { x: y, y: -x } : { x, y });
  const onPictureDown = (e) => {
    swipe.current = { ...local(e.clientX, e.clientY), done: false };
  };
  const onPictureUp = (e) => {
    const p = local(e.clientX, e.clientY);
    const dy = p.y - swipe.current.y;
    const dx = p.x - swipe.current.x;
    if (Math.abs(dy) < 50 || Math.abs(dy) < Math.abs(dx) * 1.5) return;
    swipe.current.done = true; // the click that follows this swipe is not a tap
    clearTimeout(tap.current.timer);
    tap.current.at = 0;
    const isFull = fullRef.current;
    if (dy < 0 && !isFull) fullscreen();
    if (dy > 0 && isFull) fullscreen();
  };
  const onPicture = (e) => {
    setMenu('');
    setIdle(false);
    if (swipe.current.done) {
      swipe.current.done = false;
      return;
    }
    const r = e.currentTarget.getBoundingClientRect();
    const x = turned() ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width;
    const side = x < 0.35 ? -1 : x > 0.65 ? 1 : 0;
    const t = tap.current;
    const now = Date.now();
    const quick = now - t.at < TAP_GAP;
    const chained = side !== 0 && now - t.lastSeek < 900;
    clearTimeout(t.timer);
    if (side !== 0 && (quick || chained)) {
      setCenter(false);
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
    t.at = now; // a single tap does not pause: it only shows the middle button
    showCenter();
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
  const leaveFake = () => {
    setFake(false);
    setFull(false);
    setIdle(false);
    document.documentElement.style.overflow = '';
  };
  const enterFake = () => {
    setFake(true);
    setFull(true);
    setIdle(false);
    document.documentElement.style.overflow = 'hidden';
  };
  const fullscreen = () => {
    const el = stage.current;
    if (!el) return;
    if (fakeRef.current) {
      leaveFake();
      return;
    }
    if (document.fullscreenElement) {
      document.exitFullscreen();
      return;
    }
    // the real full screen where the browser gives one (a phone is turned to the side for a video); where it does not
    // (many app WebViews, iPhone) our page fills the screen itself
    let open = null;
    try {
      open = el.requestFullscreen ? el.requestFullscreen() : null;
    } catch {
      open = null;
    }
    if (!open || !open.then) {
      enterFake();
      return;
    }
    open
      .then(() => {
        if (window.screen.orientation && window.screen.orientation.lock) window.screen.orientation.lock('landscape').catch(() => {});
      })
      .catch(() => {
        if (!document.fullscreenElement) enterFake();
      });
    setTimeout(() => {
      if (!document.fullscreenElement && !fakeRef.current && !fullRef.current) enterFake(); // it said yes but nothing happened
    }, 500);
  };
  useEffect(() => {
    const on = () => {
      if (fakeRef.current) return;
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
    const key = (e) => {
      if (e.key === 'Escape' && fakeRef.current) leaveFake();
    };
    document.addEventListener('fullscreenchange', on);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('fullscreenchange', on);
      document.removeEventListener('keydown', key);
      document.documentElement.style.overflow = '';
    };
  }, []);
  // in full screen the buttons fade out 3 seconds after the last touch while the video plays
  // the middle button stays while the video is paused; while it plays it hides 3 seconds after the last tap
  const [centerKey, setCenterKey] = useState(0);
  useEffect(() => {
    if (!center || !playing) return undefined;
    const id = setTimeout(() => setCenter(false), 3000);
    return () => clearTimeout(id);
  }, [center, playing, centerKey]);
  const showCenter = () => {
    setCenter(true);
    setCenterKey((n) => n + 1);
  };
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

  const shown = seeking ?? now;

  return (
    <div className={`vp-stage${full ? ' is-full' : ''}${fake ? ' is-fake' : ''}${full && idle ? ' is-idle' : ''}`} ref={stage} onPointerMove={poke} onPointerDown={poke}>
      <div className="vp-screen">
        <div className="vp-frame" ref={holder} />
        {/* our own layer on the picture: taps and double taps (see onPicture); the host's right-click menu is not offered */}
        <div className="vp-hit" onClick={onPicture} onPointerDown={onPictureDown} onPointerUp={onPictureUp} onContextMenu={(e) => e.preventDefault()} />
        {started && (
          <button
            type="button"
            className={`vp-center${!playing || center ? '' : ' is-hidden'}`}
            onClick={() => {
              toggle();
              showCenter();
            }}
            aria-label={playing ? 'Pause' : 'Play'}
            tabIndex={!playing || center ? 0 : -1}
          >
            <ion-icon name={playing ? 'pause' : 'play'}></ion-icon>
          </button>
        )}
        {flash && (
          <div key={flash.key} className={`vp-flash ${flash.side < 0 ? 'is-left' : 'is-right'}`}>
            {flash.side < 0 ? '-' : '+'}
            {SEEK_STEP} sec
          </div>
        )}
        {!started && (
          <button type="button" className="vp-cover" onClick={toggle} disabled={!ready} aria-label="Play video">
            <img src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`} alt="" />
            <span className="vp-cover-dim" />
            {ready ? (
              <span className="vp-cover-play">
                <ion-icon name="play"></ion-icon>
              </span>
            ) : (
              <span className="vp-spin" role="status" aria-label="Loading video" />
            )}
          </button>
        )}
        {error && <div className="vp-wait vp-error">{error}</div>}
      </div>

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
          <button type="button" className="vp-chip" onClick={() => setMenu(menu === 'quality' ? '' : 'quality')} disabled={!ready} aria-label="Quality" aria-expanded={menu === 'quality'}>
            {quality === 'auto' ? 'Auto' : QUALITY_NAMES[quality]}
          </button>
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
    </div>
  );
}
