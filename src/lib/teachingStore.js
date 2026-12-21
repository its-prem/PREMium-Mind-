/** History of the admin's Teaching page: the opened files are kept on this device (IndexedDB), nothing is uploaded. */
const DB = 'pm_teaching';
const STORE = 'files';

function run(mode, work) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'key' });
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(STORE, mode);
      const out = work(tx.objectStore(STORE));
      tx.oncomplete = () => { db.close(); resolve(out?.result); };
      tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}

/** Newest first. */
export const listFiles = async () => (await run('readonly', (s) => s.getAll())).sort((a, b) => b.opened - a.opened);
/** The same file (name and size) stays one line of the history and moves to the top. */
export const saveFile = (file, opened = Date.now()) =>
  run('readwrite', (s) => s.put({ key: `${file.name}|${file.size}`, name: file.name, size: file.size, opened, blob: file }));
export const removeFile = (key) => run('readwrite', (s) => s.delete(key));
