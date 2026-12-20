/**
 * Opens the PDF reader at /watch/<product id>. The file path, title and the other details travel inside the browser
 * (history state + sessionStorage of this tab), never in the address bar. The server still checks every request.
 */
const KEY = 'pm_watch_';

export function saveWatch(id, details) {
  try {
    sessionStorage.setItem(KEY + (id || 'last'), JSON.stringify(details));
  } catch {
    /* storage blocked: the history state is enough */
  }
}

export function readWatch(id) {
  try {
    return JSON.parse(sessionStorage.getItem(KEY + (id || 'last')) || 'null');
  } catch {
    return null;
  }
}

/** details: { file | src, title, download, dlmsg } */
export function openWatch(navigate, id, details, options = {}) {
  saveWatch(id, details);
  navigate(id ? `/watch/${id}` : '/watch', { ...options, state: { watch: details } });
}
