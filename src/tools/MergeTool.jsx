import React, { useEffect, useRef, useState } from 'react';
import { loadPdfLib, formatBytes } from '../lib/cdn';
import { AddMore, FilePick, NameField, Steps, baseName, moveItem, openPdf, pdfGlance, safeName } from './shared';
import ResultActions from './ResultActions';
import SortList from './SortList';
import { useIncoming } from './handoff';

let uid = 1;

/** PDF Merge: join many PDFs into one. */
export default function MergeTool() {
  const [files, setFiles] = useState([]); // [{ id, file }]
  const [look, setLook] = useState({}); // by id: { pages, thumb } or { bad }
  const [outName, setOutName] = useState(null); // null = made from the first file's name
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [msg, setMsg] = useState(null);

  useEffect(() => setResult(null), [files]);

  // a small picture and the page count of every file, one after the other
  const asked = useRef(new Set());
  useEffect(() => {
    files.forEach(({ id, file }) => {
      if (asked.current.has(id)) return;
      asked.current.add(id);
      pdfGlance(file)
        .then((g) => setLook((cur) => ({ ...cur, [id]: g })))
        .catch((e) => setLook((cur) => ({ ...cur, [id]: { bad: e.name === 'PasswordException' ? 'Locked with a password' : 'Cannot be opened' } })));
    });
  }, [files]);

  const add = (list) => {
    const pdfs = list.filter((f) => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name));
    const added = pdfs.map((f) => ({ id: uid++, file: f }));
    setFiles((cur) => [...cur, ...added]);
    setMsg(pdfs.length < list.length ? { err: true, text: 'Only PDF files were added.' } : null);
  };
  useIncoming('merge', add);

  const byName = () =>
    setFiles((cur) => [...cur].sort((a, b) => a.file.name.localeCompare(b.file.name, undefined, { numeric: true, sensitivity: 'base' })));

  const merge = async () => {
    setBusy(true);
    setMsg(null);
    setResult(null);
    try {
      const lib = await loadPdfLib();
      const out = await lib.PDFDocument.create();
      for (const item of files) {
        const src = await openPdf(lib, item.file);
        const pages = await out.copyPages(src, src.getPageIndices());
        pages.forEach((p) => out.addPage(p));
      }
      const bytes = await out.save();
      setResult({ blob: new Blob([bytes], { type: 'application/pdf' }), pages: out.getPageCount() });
    } catch (e) {
      setMsg({ err: true, text: `Could not merge: ${e.message || 'a file may be corrupt or password-protected.'}` });
    } finally {
      setBusy(false);
    }
  };

  const shownName = outName ?? (files[0] ? `${baseName(files[0].file.name)}-merged` : 'merged');
  const total = files.reduce((n, f) => n + (look[f.id]?.pages || 0), 0);

  return (
    <div className="tl-panel">
      <h2>PDF Merge</h2>
      <Steps at={result ? 3 : files.length ? 2 : 1} second="Set order" />
      {files.length === 0 ? (
        <FilePick accept="application/pdf" multiple onFiles={add} label="Tap to choose PDFs" hint="Select 2 or more PDFs" />
      ) : (
        <>
          <div className="tl-bar">
            <AddMore accept="application/pdf" onFiles={add} />
            {files.length > 2 && (
              <button type="button" className="tl-btn is-ghost is-small" onClick={byName}>A to Z</button>
            )}
            <button type="button" className="tl-link" onClick={() => setFiles([])}>Clear all</button>
          </div>
          <SortList
            items={files.map((f) => {
              const g = look[f.id];
              return {
                id: f.id,
                name: f.file.name,
                thumb: g?.thumb,
                bad: !!g?.bad,
                meta: g?.bad || `${g ? `${g.pages} page${g.pages === 1 ? '' : 's'}, ` : ''}${formatBytes(f.file.size)}`,
              };
            })}
            onMove={(from, to) => setFiles((cur) => moveItem(cur, from, to))}
            onRemove={(id) => setFiles((cur) => cur.filter((x) => x.id !== id))}
          />
          <p className="tl-tip">{files.length < 2 ? 'Add one more PDF to merge.' : 'Hold the lines on the left and drag to change the order.'}</p>
          <button type="button" className="tl-btn is-main tl-go" disabled={files.length < 2 || busy} onClick={merge}>
            <ion-icon name="git-merge-outline"></ion-icon> {busy ? 'Merging...' : `Merge ${files.length} PDFs${total ? ` (${total} pages)` : ''}`}
          </button>
        </>
      )}

      {result && (
        <ResultActions
          from="merge"
          title="Your PDF is ready"
          info={`${result.pages} pages, ${formatBytes(result.blob.size)}`}
          files={[{ blob: result.blob, name: safeName(shownName, 'pdf', 'merged') }]}
          onRename={setOutName}
          onMessage={(t) => setMsg({ ok: true, text: t })}
        >
          <NameField value={shownName} onChange={setOutName} ext="pdf" placeholder="merged" />
        </ResultActions>
      )}
      {msg && <p className={`tl-msg ${msg.ok ? 'is-ok' : ''} ${msg.err ? 'is-err' : ''}`}>{msg.text}</p>}
    </div>
  );
}
