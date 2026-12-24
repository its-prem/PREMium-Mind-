/**
 * "Open with PREMium Mind": the Android app hands over a file that was tapped in the phone's Files app, WhatsApp, ...
 * The app opens /my-store?open=1 and calls window.__pmOpenedFile(token, name, mime, size) once the page is ready;
 * the bytes are then read in parts through its bridge.
 */
const PART = 192 * 1024; // must be a multiple of 3, so the parts of base64 stand alone

async function read(token, name, mime, size) {
  const app = window.AndroidPdfSaver;
  const bytes = new Uint8Array(size);
  let at = 0;
  while (at < size) {
    const part = atob(app.openedFileChunk(token, at, PART));
    if (!part.length) throw new Error('This file could not be read.');
    for (let i = 0; i < part.length; i += 1) bytes[at + i] = part.charCodeAt(i);
    at += part.length;
    await new Promise((r) => setTimeout(r, 0)); // eslint-disable-line no-await-in-loop
  }
  app.openedFileDone?.(token);
  return new File([bytes], name, { type: mime });
}

/** onFile(file) for every file the app hands over, onError(message); returns a function that stops it */
export function listenForOpened(onFile, onError) {
  const take = (token, name, mime, size) => {
    read(token, name, mime, Number(size)).then(onFile, () => onError('This file could not be opened. Please try again.'));
  };
  window.__pmOpenedFile = take;
  return () => {
    if (window.__pmOpenedFile === take) delete window.__pmOpenedFile;
  };
}

/** the page was opened by the app for such a file */
export const openedByApp = () => new URLSearchParams(window.location.search).has('open') && typeof window.AndroidPdfSaver?.openedFileChunk === 'function';
