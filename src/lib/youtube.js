/**
 * YouTube helpers: find the video id in a pasted link, and load YouTube's official player API once.
 * The video is always played by YouTube's own player (inside our page); we only draw our own buttons around it.
 */

/** The 11-letter video id of a YouTube link (watch, youtu.be, embed, shorts, live) or of a bare id; '' when none. */
export function youtubeId(text) {
  const t = String(text || '').trim();
  if (/^[\w-]{11}$/.test(t)) return t;
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
    const host = u.hostname.replace(/^www\.|^m\./, '');
    let id = '';
    if (host === 'youtu.be') id = u.pathname.split('/')[1] || '';
    else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      id = u.searchParams.get('v') || (u.pathname.match(/^\/(?:embed|shorts|live|v)\/([\w-]{11})/) || [])[1] || '';
    }
    return /^[\w-]{11}$/.test(id) ? id : '';
  } catch {
    return '';
  }
}

/** The id of a Google Drive file from a share link (file/d/<id>, open?id=<id>, uc?id=<id>); '' when none. */
export function driveId(text) {
  const t = String(text || '').trim();
  if (!/drive\.google\.com|docs\.google\.com/i.test(t)) return '';
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
    const id = (u.pathname.match(/\/d\/([\w-]{15,})/) || [])[1] || u.searchParams.get('id') || '';
    return /^[\w-]{15,}$/.test(id) ? id : '';
  } catch {
    return '';
  }
}

/** What a pasted link points to: a YouTube id (11 letters), 'd:<id>' for a Google Drive file, or '' when it is neither. */
export function videoKey(text) {
  const y = youtubeId(text);
  if (y) return y;
  const d = driveId(text);
  return d ? `d:${d}` : '';
}

let apiPromise = null;

/** window.YT, loaded from youtube.com on the first call. */
export function loadYouTubeApi() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (!apiPromise) {
    apiPromise = new Promise((resolve, reject) => {
      const done = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (typeof done === 'function') done();
        resolve(window.YT);
      };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      s.onerror = () => {
        apiPromise = null;
        reject(new Error('Could not load the video player. Check your internet.'));
      };
      document.head.appendChild(s);
    });
  }
  return apiPromise;
}

export const formatTime = (sec) => {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
};
