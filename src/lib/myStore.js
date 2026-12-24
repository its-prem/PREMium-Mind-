/**
 * "My Store": the student's own PDFs, photos, folders and notes, kept on THIS phone only.
 * Nothing is sent to the server. It uses the browser storage (IndexedDB) of the app, so it also
 * works in older versions of the Android app (no new native part is needed).
 *
 * Each student (email) has a store of his own on the device, so two accounts on one phone do not see each other's files.
 *
 * Items: { id, type: 'folder' | 'file' | 'note', parent: 'root' | folderId, name, mime, size, created, updated, text }
 * The file bytes are kept in a second table (blobs) so a list of items stays light.
 */
import { getStoredEmail } from './session';
import { isSlides, slidesPicture } from './slides';

const ROOT = 'root';
const ITEMS = 'items';
const BLOBS = 'blobs';

const dbName = () => `pm_mystore_${String(getStoredEmail() || 'guest').toLowerCase()}`;

const makeId = () => (window.crypto?.randomUUID ? window.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

export const myStoreSupported = () => typeof window !== 'undefined' && !!window.indexedDB;

function openDb() {
  return new Promise((resolve, reject) => {
    if (!myStoreSupported()) {
      reject(new Error('This phone does not allow saving files here.'));
      return;
    }
    const req = indexedDB.open(dbName(), 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      const items = db.createObjectStore(ITEMS, { keyPath: 'id' });
      items.createIndex('parent', 'parent');
      db.createObjectStore(BLOBS);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Could not open My Store.'));
  });
}

/** runs fn(tx) in one transaction and resolves with what fn returns once the transaction is complete */
async function withTx(stores, mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    let out;
    try {
      out = fn(tx);
    } catch (e) {
      db.close();
      reject(e);
      return;
    }
    tx.oncomplete = () => {
      db.close();
      resolve(out);
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error || new Error('Could not save. The device may be out of space.'));
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Could not save. The device may be out of space.'));
    };
  });
}

const asPromise = (req) =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

/** ask the phone not to throw this data away when it runs low on space (safe to ignore if refused) */
export function keepMyStore() {
  try {
    navigator.storage?.persist?.();
  } catch {
    /* not supported */
  }
}

const sortItems = (a, b) => {
  // items the student has put in an order come first, in that order; new ones follow (folders first, then by name)
  const ao = Number.isFinite(a.order) ? a.order : null;
  const bo = Number.isFinite(b.order) ? b.order : null;
  if (ao !== null && bo !== null) return ao - bo;
  if (ao !== null) return -1;
  if (bo !== null) return 1;
  const rank = (x) => (x.type === 'folder' ? 0 : 1);
  if (rank(a) !== rank(b)) return rank(a) - rank(b);
  return String(a.name).localeCompare(String(b.name), undefined, { numeric: true, sensitivity: 'base' });
};

export async function listAll() {
  const db = await openDb();
  try {
    return await asPromise(db.transaction(ITEMS, 'readonly').objectStore(ITEMS).getAll());
  } finally {
    db.close();
  }
}

const THUMB_W = 140; // width of the small picture kept with each file

/** a small picture of a photo or of the first page of a PDF (a data address of a JPEG), or '' if it cannot be made */
export async function makeThumb(blob, name = '', width = THUMB_W) {
  try {
    if (isSlides({ type: blob.type, name })) return await slidesPicture(blob);
    const canvas = document.createElement('canvas');
    const isPdfFile = blob.type === 'application/pdf' || /\.pdf$/i.test(name);
    if (isPdfFile) {
      const { loadPdfJs } = await import('./pdfViewer');
      const pdfjs = await loadPdfJs();
      const doc = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
      const page = await doc.getPage(1);
      const base = page.getViewport({ scale: 1 });
      const view = page.getViewport({ scale: (width * 1.5) / base.width }); // a little sharper than needed
      canvas.width = Math.floor(view.width);
      canvas.height = Math.floor(view.height);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: view }).promise;
      doc.destroy?.();
    } else {
      const url = URL.createObjectURL(blob);
      try {
        const img = await new Promise((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = reject;
          el.src = url;
        });
        const scale = Math.min(1, (width * 1.5) / img.naturalWidth);
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    return canvas.toDataURL('image/jpeg', 0.7);
  } catch {
    return '';
  }
}

/** writes the small picture of a file that was saved without one */
export async function setThumb(id, thumb) {
  const db = await openDb();
  try {
    const item = await asPromise(db.transaction(ITEMS, 'readonly').objectStore(ITEMS).get(id));
    if (!item) return;
    await withTx(ITEMS, 'readwrite', (tx) => tx.objectStore(ITEMS).put({ ...item, thumb: thumb || '-' })); // '-' = tried, none possible
  } finally {
    db.close();
  }
}

/** the folders and files inside one folder (folders first, then A to Z) */
export async function listFolder(parent = ROOT) {
  const all = await listAll();
  return all.filter((x) => x.parent === parent && x.type !== 'note').sort(sortItems);
}

/** remembers the order the student dragged the items of one folder into (ids in the wanted order) */
export async function reorderItems(ids) {
  const db = await openDb();
  try {
    const all = await asPromise(db.transaction(ITEMS, 'readonly').objectStore(ITEMS).getAll());
    const byId = new Map(all.map((x) => [x.id, x]));
    await withTx(ITEMS, 'readwrite', (tx) => {
      const store = tx.objectStore(ITEMS);
      ids.forEach((id, i) => {
        const it = byId.get(id);
        if (it) store.put({ ...it, order: i });
      });
    });
  } finally {
    db.close();
  }
}

export async function listNotes() {
  const all = await listAll();
  return all.filter((x) => x.type === 'note').sort((a, b) => b.updated - a.updated);
}

const cleanName = (name, fallback) => String(name || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || fallback;

/** a name that is not used yet in that folder: "Notes", "Notes (2)", ... */
async function freeName(parent, wanted, exceptId) {
  const used = new Set((await listAll()).filter((x) => x.parent === parent && x.id !== exceptId && x.type !== 'note').map((x) => x.name.toLowerCase()));
  if (!used.has(wanted.toLowerCase())) return wanted;
  const dot = wanted.lastIndexOf('.');
  const base = dot > 0 ? wanted.slice(0, dot) : wanted;
  const ext = dot > 0 ? wanted.slice(dot) : '';
  for (let n = 2; n < 1000; n += 1) {
    const tryName = `${base} (${n})${ext}`;
    if (!used.has(tryName.toLowerCase())) return tryName;
  }
  return `${base} (${Date.now()})${ext}`;
}

export async function createFolder(parent, name) {
  const item = { id: makeId(), type: 'folder', parent, name: await freeName(parent, cleanName(name, 'New folder')), created: Date.now(), updated: Date.now() };
  await withTx(ITEMS, 'readwrite', (tx) => tx.objectStore(ITEMS).put(item));
  return item;
}

/** saves a PDF or a photo (a File or a Blob) into a folder of My Store */
export async function addFile(parent, blob, name) {
  keepMyStore();
  const item = {
    id: makeId(),
    type: 'file',
    parent,
    name: await freeName(parent, cleanName(name || blob.name, 'File')),
    mime: blob.type || '',
    size: blob.size || 0,
    thumb: await makeThumb(blob, name || blob.name),
    created: Date.now(),
    updated: Date.now(),
  };
  await withTx([ITEMS, BLOBS], 'readwrite', (tx) => {
    tx.objectStore(BLOBS).put(blob, item.id);
    tx.objectStore(ITEMS).put(item);
  });
  return item;
}

/** used by the "Save to My Store" buttons of the Free Tools */
export const saveToMyStore = (blob, name) => addFile(ROOT, blob, name);

export async function getBlob(id) {
  const db = await openDb();
  try {
    return await asPromise(db.transaction(BLOBS, 'readonly').objectStore(BLOBS).get(id));
  } finally {
    db.close();
  }
}

export async function renameItem(id, name) {
  const all = await listAll();
  const item = all.find((x) => x.id === id);
  if (!item) return;
  const next = { ...item, name: item.type === 'note' ? cleanName(name, 'Untitled') : await freeName(item.parent, cleanName(name, item.name), id), updated: Date.now() };
  await withTx(ITEMS, 'readwrite', (tx) => tx.objectStore(ITEMS).put(next));
}

/** deletes the item; a folder takes everything inside it too */
export async function deleteItem(id) {
  const all = await listAll();
  const gone = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    all.forEach((x) => {
      if (!gone.has(x.id) && gone.has(x.parent)) {
        gone.add(x.id);
        grew = true;
      }
    });
  }
  await withTx([ITEMS, BLOBS], 'readwrite', (tx) => {
    gone.forEach((g) => {
      tx.objectStore(ITEMS).delete(g);
      tx.objectStore(BLOBS).delete(g);
    });
  });
}

/** every folder with its full path, for the "Move to" list; the folders inside `except` are left out (cannot move into itself) */
export async function folderChoices(except) {
  const all = await listAll();
  const folders = all.filter((x) => x.type === 'folder');
  const byId = new Map(folders.map((f) => [f.id, f]));
  const inside = (f) => {
    for (let cur = f; cur; cur = byId.get(cur.parent)) if (cur.id === except) return true;
    return false;
  };
  const pathOf = (f) => {
    const parts = [];
    for (let cur = f; cur; cur = byId.get(cur.parent)) parts.unshift(cur.name);
    return parts.join(' / ');
  };
  const list = folders.filter((f) => !except || !inside(f)).map((f) => ({ id: f.id, path: pathOf(f) }));
  list.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true, sensitivity: 'base' }));
  return [{ id: ROOT, path: 'My Store (main)' }, ...list];
}

export async function moveItem(id, parent) {
  const all = await listAll();
  const item = all.find((x) => x.id === id);
  if (!item || item.parent === parent) return;
  const next = { ...item, parent, name: await freeName(parent, item.name, id), updated: Date.now() };
  await withTx(ITEMS, 'readwrite', (tx) => tx.objectStore(ITEMS).put(next));
}

export async function createNote() {
  const item = { id: makeId(), type: 'note', parent: ROOT, name: 'Untitled', text: '', created: Date.now(), updated: Date.now() };
  await withTx(ITEMS, 'readwrite', (tx) => tx.objectStore(ITEMS).put(item));
  return item;
}

export async function saveNote(id, name, text, pages) {
  const db = await openDb();
  try {
    const item = await asPromise(db.transaction(ITEMS, 'readonly').objectStore(ITEMS).get(id));
    if (!item) return null;
    const next = { ...item, name: cleanName(name, 'Untitled'), text: String(text || '').slice(0, 200000), pages: Array.isArray(pages) ? pages.map((h) => String(h).slice(0, 200000)).slice(0, 60) : item.pages,
    html: Array.isArray(pages) ? String(pages[0] || '') : item.html, updated: Date.now() };
    await withTx(ITEMS, 'readwrite', (tx) => tx.objectStore(ITEMS).put(next));
    return next;
  } finally {
    db.close();
  }
}

/** how much room the saved files take */
export async function usedBytes() {
  return (await listAll()).reduce((sum, x) => sum + (Number(x.size) || 0), 0);
}

export const ROOT_ID = ROOT;
