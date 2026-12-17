/** JUT's official diploma syllabus files (server/jut_syllabus.php). The last list is kept for a quick start. */
import { useEffect, useState } from 'react';
import { SITE_API } from './api';

const KEY = 'pm_jut_syllabus';

const saved = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
};

export const jutFileUrl = (id) => `${SITE_API}/jut_syllabus.php?file=${encodeURIComponent(id)}`;

export function useJutSyllabus(sem) {
  const [sems, setSems] = useState(saved);

  useEffect(() => {
    let off = false;
    fetch(`${SITE_API}/jut_syllabus.php`, { mode: 'cors', credentials: 'omit' })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        if (d.status !== 'success' || !d.sems) return;
        try {
          localStorage.setItem(KEY, JSON.stringify(d.sems));
        } catch {
          /* storage full or blocked */
        }
        if (!off) setSems(d.sems);
      })
      .catch(() => {});
    return () => {
      off = true;
    };
  }, []);

  return { branches: sems[sem]?.branches || {}, files: sems[sem]?.files || [], has: (n) => !!sems[n] };
}
