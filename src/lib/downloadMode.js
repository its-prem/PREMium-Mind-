/**
 * Download rule of a product, decided in the admin (Products → edit → Download):
 *   instant  – download works right away            (allow_download = 1)
 *   timed    – download unlocks by itself at a time (allow_download = 0 and download_at set, in India time)
 *   none     – download is not allowed              (allow_download = 0, no time)
 * Pass a database row (or an object with allow_download / download_at).
 */

/** "2026-12-05 18:00:00" or "2026-12-05T18:00" (India time) -> Date, or null. */
export function parseIst(value) {
  const v = String(value || '').trim();
  if (!v || v.startsWith('0000')) return null;
  const iso = v.replace(' ', 'T');
  const d = new Date(`${iso.length === 16 ? `${iso}:00` : iso}+05:30`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function downloadState(row, now = Date.now()) {
  const a = row?.allow_download;
  if (a === true || a === 1 || a === '1') return { mode: 'instant' };
  const at = parseIst(row?.download_at);
  if (at) return now >= at.getTime() ? { mode: 'instant' } : { mode: 'timed', at };
  return { mode: 'none' };
}

/** Milliseconds left -> "2d 03:14:09" (or "03:14:09" when under a day). */
export function formatCountdown(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const p = (n) => String(n).padStart(2, '0');
  return `${d > 0 ? `${d}d ` : ''}${p(h)}:${p(m)}:${p(s)}`;
}

/** "5 Dec, 6:00 PM" */
export function formatWhen(date) {
  return date
    .toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  })
    .replace(/(am|pm)/i, (x) => x.toUpperCase());
}
