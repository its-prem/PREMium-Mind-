/** History of the admin's Teaching page: the opened files are kept on this device (IndexedDB), nothing is uploaded. */
const DB = 'pm_teaching';
const STORE = 'files';
const INK = 'ink'; // what was written on a file's pages and white boards

function run(mode, work, store = STORE) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'key' });
      if (!db.objectStoreNames.contains(INK)) db.createObjectStore(INK, { keyPath: 'key' });
    };
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      const tx = db.transaction(store, mode);
      const out = work(tx.objectStore(store));
      tx.oncomplete = () => { db.close(); resolve(out?.result); };
      tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}

/** The same file (name and size) is one entry, both in the history and for its writing. */
export const fileKey = (file) => `${file.name}|${file.size}`;
/** Newest first. */
export const listFiles = async () => (await run('readonly', (s) => s.getAll())).sort((a, b) => b.opened - a.opened);
/** The same file (name and size) stays one line of the history and moves to the top. */
export const saveFile = (file, opened = Date.now()) =>
  run('readwrite', (s) => s.put({ key: fileKey(file), name: file.name, size: file.size, opened, blob: file }));
export const removeFile = async (key) => {
  await run('readwrite', (s) => s.delete(key));
  await run('readwrite', (s) => s.delete(key), INK);
};
export const loadInk = (key) => run('readonly', (s) => s.get(key), INK);
export const saveInk = (key, page, board) => run('readwrite', (s) => s.put({ key, page, board }), INK);
