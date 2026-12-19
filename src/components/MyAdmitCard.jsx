/**
 * The student's own admit card PDF (saved from JUT), kept on this phone only: View it in our reader, or Download it again.
 * The file's bytes are never changed and never sent anywhere.
 */
import React, { useEffect, useState } from 'react';
import SyllabusViewer from '../pages/SyllabusViewer';
import { saveFile } from '../lib/saveFile';

const MAX_BYTES = 10 * 1024 * 1024;

/** one small IndexedDB store holding the one file */
function store(mode, action) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('pm_my_admit', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('card');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('card', mode);
      const req = action(tx.objectStore('card'));
      tx.oncomplete = () => {
        db.close();
        resolve(req.result);
      };
      tx.onerror = tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}

export default function MyAdmitCard() {
  const [saved, setSaved] = useState(null); // { name, blob }
  const [viewing, setViewing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    store('readonly', (s) => s.get('file'))
      .then((v) => setSaved(v || null))
      .catch(() => {});
  }, []);

  const add = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    if (file.size > MAX_BYTES) return setError('This file is too big (10 MB at most).');
    try {
      const head = await file.slice(0, 5).text();
      if (head !== '%PDF-') return setError('Choose the PDF file you saved from JUT.');
      const value = { name: file.name, blob: new Blob([await file.arrayBuffer()], { type: 'application/pdf' }) };
      await store('readwrite', (s) => s.put(value, 'file'));
      setSaved(value);
    } catch {
      setError('Could not save the file on this phone.');
    }
  };

  const remove = async () => {
    if (!window.confirm('Remove the admit card from this phone?')) return;
    await store('readwrite', (s) => s.delete('file')).catch(() => {});
    setSaved(null);
  };

  return (
    <section className="ac-mine">
      <h3>My admit card PDF</h3>
      {saved ? (
        <>
          <p className="ac-file">{saved.name}</p>
          <div className="ac-actions">
            <button type="button" className="ac-open" onClick={() => setViewing(true)}>
              View
            </button>
            <button type="button" className="ac-open ac-dark" onClick={async () => saveFile(await saved.blob.arrayBuffer(), saved.name, 'application/pdf')}>
              Download
            </button>
          </div>
          <button type="button" className="ac-link" onClick={remove}>
            Remove from this phone
          </button>
        </>
      ) : (
        <>
          <p>Saved your card from JUT as a PDF? Add it once, then view or download it here any time.</p>
          <label className="ac-open ac-add">
            Add my PDF
            <input type="file" accept="application/pdf" onChange={add} />
          </label>
        </>
      )}
      {error && <p className="ac-error" role="alert">{error}</p>}
      <small>Stays only on this phone. It is shown exactly as it is.</small>
      {viewing && saved && <SyllabusViewer name="Admit card" file={saved.blob} backLabel="Admit card" onClose={() => setViewing(false)} />}
    </section>
  );
}
