/** JUT university notices, read through our server (server/jut_notices.php). The last list is kept for a quick start. */
import { useEffect, useState } from 'react';
import { SITE_API } from './api';

const KEY = 'pm_jut_notices';
const EMPTY = { latest: [], archive: [] };

const saved = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || EMPTY;
  } catch {
    return EMPTY;
  }
};

export const noticeFileUrl = (key, page) => `${SITE_API}/jut_notices.php?file=${encodeURIComponent(key)}${page ? `&page=${page}` : ''}`;

/** JUT's older uploads, one page at a time: call loadMore() to go further back. */
export function useOlderNotices() {
  const [older, setOlder] = useState({ items: [], page: 0, more: true, busy: false, failed: false });

  const load = (page) => {
    setOlder((o) => ({ ...o, busy: true, failed: false }));
    fetch(`${SITE_API}/jut_notices.php?older=${page}`, { mode: 'cors', credentials: 'omit' })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        if (!Array.isArray(d.items)) throw new Error('failed');
        const items = d.items.map((n) => ({ ...n, page }));
        setOlder((o) => ({ items: [...o.items.filter((x) => x.page !== page), ...items], page, more: !!d.more, busy: false, failed: false }));
      })
      .catch(() => setOlder((o) => ({ ...o, busy: false, failed: true })));
  };

  useEffect(() => {
    load(1);
  }, []);

  return { ...older, loadMore: () => load(older.page + 1) };
}

export function useJutNotices() {
  const [data, setData] = useState(saved);
  const [state, setState] = useState('loading'); // loading | ready | error

  useEffect(() => {
    let off = false;
    fetch(`${SITE_API}/jut_notices.php`, { mode: 'cors', credentials: 'omit' })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        if (d.status !== 'success') throw new Error('failed');
        const list = { latest: d.latest || [], archive: d.archive || [] };
        try {
          localStorage.setItem(KEY, JSON.stringify(list));
        } catch {
          /* storage full or blocked */
        }
        if (!off) {
          setData(list);
          setState('ready');
        }
      })
      .catch(() => !off && setState('error'));
    return () => {
      off = true;
    };
  }, []);

  return { ...data, state };
}

/** The notices the admin wrote (server/own_notices.php), in the same shape as JUT's. */
export function useOwnNotices() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    let off = false;
    fetch(`${SITE_API}/own_notices.php`, { mode: 'cors', credentials: 'omit' })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        if (off || !Array.isArray(d.items)) return;
        setItems(d.items.map((n) => ({ ...n, key: n.id, own: true, url: n.link, type: n.file || (n.link ? 'link' : 'text') })));
      })
      .catch(() => {});
    return () => {
      off = true;
    };
  }, []);
  return items;
}

export const ownFileUrl = (id) => `${SITE_API}/own_notices.php?file=${encodeURIComponent(id)}`;

export const noticeDate = (d) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
