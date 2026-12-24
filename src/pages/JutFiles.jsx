/** JUT's official files of one semester, folder by folder, as on JUT's Drive. PDFs open in the full screen viewer of the Free Tools. */
import React, { Suspense, lazy, useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { jutFileUrl, useJutSyllabus } from '../lib/jutSyllabus';
import './JutFiles.css';

const PdfViewer = lazy(() => import('../tools/PdfViewer'));

const TONES = ['#dc2626', '#2563eb', '#d97706', '#059669', '#7c3aed', '#0891b2'];

// the chain of folders down to the one with this id
const pathTo = (items, id, trail = []) => {
  for (const e of items) {
    if (!e.items) continue;
    if (e.id === id) return [...trail, e];
    const found = pathTo(e.items, id, [...trail, e]);
    if (found) return found;
  }
  return null;
};

export default function JutFiles({ sem, folder }) {
  const navigate = useNavigate();
  const jut = useJutSyllabus();
  const [open, setOpen] = useState(null); // { name, file | drive }
  const [busy, setBusy] = useState('');
  const close = useCallback(() => setOpen(null), []);

  const root = jut.tree(sem);
  const path = (folder && pathTo(root, folder)) || [];
  const items = path.length ? path[path.length - 1].items : root;
  const folders = items.filter((e) => e.items);
  const files = items.filter((e) => !e.items);
  const to = (id) => `/syllabus/sem/${sem}?view=jut${id ? `&d=${encodeURIComponent(id)}` : ''}`;

  const view = async (f) => {
    if (busy) return;
    setBusy(f.id);
    try {
      const res = await fetch(jutFileUrl(f.id), { mode: 'cors', credentials: 'omit' });
      if (!res.ok) throw new Error('failed');
      setOpen({ id: f.id, file: await res.blob(), name: f.name });
    } catch {
      setOpen({ drive: f.id, name: f.name }); // too big for our server: Drive's own preview
    }
    setBusy('');
  };

  return (
    <section className="jf">
      {path.length > 0 && (
        <nav className="jf-path" aria-label="Folder">
          <button type="button" onClick={() => navigate(to(''), { replace: true })}>
            JUT Official
          </button>
          {path.map((p, i) => (
            <React.Fragment key={p.id}>
              <ion-icon name="chevron-forward-outline"></ion-icon>
              <button type="button" disabled={i === path.length - 1} onClick={() => navigate(to(p.id), { replace: true })}>
                {p.name}
              </button>
            </React.Fragment>
          ))}
        </nav>
      )}

      {folders.length > 0 && (
        <div className="jf-folders">
          {folders.map((e, i) => (
            <button key={e.id} type="button" className="jf-folder" style={{ '--tone': TONES[i % TONES.length] }} onClick={() => navigate(to(e.id))}>
              <span className="jf-shape" aria-hidden="true">
                <ion-icon name="document-text-outline"></ion-icon>
              </span>
              <b>{e.name}</b>
              <span className="jf-count">
                {e.items.length} {e.items.length === 1 ? 'item' : 'items'}
                <ion-icon name="arrow-forward-outline"></ion-icon>
              </span>
            </button>
          ))}
        </div>
      )}

      {files.map((e) => (
        <button key={e.id} type="button" className="jf-row" disabled={!!busy} onClick={() => view(e)}>
          <span className="jf-icon">PDF</span>
          <span className="jf-name">
            <b>{e.name}</b>
            <small>{busy === e.id ? 'Opening…' : 'Tap to read'}</small>
          </span>
          <ion-icon class="jf-go" name="chevron-forward-outline"></ion-icon>
        </button>
      ))}

      {!items.length && <p className="tl-help sy-soon">{jut.loading ? 'Loading…' : 'JUT has not put files for this semester yet.'}</p>}

      {open && (
        <Suspense fallback={null}>
          <PdfViewer name={open.name} file={open.file} driveId={open.drive} placeId={open.id && `jut-${open.id}`} noSave onClose={close} />
        </Suspense>
      )}
    </section>
  );
}
