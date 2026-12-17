/** JUT's official diploma syllabus files (server/jut_syllabus.php). The last list is kept for a quick start. */
import { useEffect, useState } from 'react';
import { SITE_API } from './api';

const KEY = 'pm_jut_tree';

const saved = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
};

export const jutFileUrl = (id) => `${SITE_API}/jut_syllabus.php?file=${encodeURIComponent(id)}`;

// an older server file answers with flat lists: put them into folders so the page still works
const fromLists = (sems) =>
  Object.fromEntries(
    Object.entries(sems).map(([n, s]) => {
      const groups = {};
      const add = (g, f) => (groups[g] = [...(groups[g] || []).filter((x) => x.id !== f.id), f]);
      Object.values(s.branches || {}).forEach((f) => add('Course Content', f));
      (s.files || []).forEach((f) => add(f.group, f));
      return [n, Object.entries(groups).map(([name, items]) => ({ id: name, name, items }))];
    })
  );

/** { tree(sem) -> folders and files of that semester, has(sem) } */
export function useJutSyllabus() {
  const [all, setAll] = useState(saved);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let off = false;
    fetch(`${SITE_API}/jut_syllabus.php`, { mode: 'cors', credentials: 'omit' })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        const tree = d.status === 'success' && (d.tree || (d.sems && fromLists(d.sems)));
        if (!tree) return;
        try {
          localStorage.setItem(KEY, JSON.stringify(tree));
        } catch {
          /* storage full or blocked */
        }
        if (!off) setAll(tree);
      })
      .catch(() => {})
      .finally(() => !off && setDone(true));
    return () => {
      off = true;
    };
  }, []);

  return { tree: (n) => all[n] || [], has: (n) => !!all[n]?.length, loading: !done };
}
