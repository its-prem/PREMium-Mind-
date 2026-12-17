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

export const noticeFileUrl = (key) => `${SITE_API}/jut_notices.php?file=${encodeURIComponent(key)}`;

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

export const noticeDate = (d) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
