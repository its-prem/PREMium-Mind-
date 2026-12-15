/** Small helpers shared by the admin tabs. */

/** "5 min ago", "3 h ago", "2 d ago" for a MySQL date string (the server time is India time, like the browser of the admin). */
export function timeAgo(value) {
  if (!value) return '';
  const t = new Date(String(value).replace(' ', 'T')).getTime();
  if (Number.isNaN(t)) return '';
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} d ago`;
  return '';
}

/** First letter for an avatar. */
export const initial = (name, email) => (name || email || '?').trim().charAt(0).toUpperCase();
