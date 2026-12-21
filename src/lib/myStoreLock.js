/**
 * My Store lock: the phone's own screen lock (fingerprint, face, PIN or pattern), asked through the Android app.
 * Only the newer app can do this; elsewhere the lock is not offered. It keeps casual eyes out, the files are not encrypted.
 */
import { getStoredEmail } from './session';

const bridge = () => (typeof window !== 'undefined' ? window.AndroidPdfSaver : null);
const KEEP = 90 * 1000; // after this long out of sight it asks again

/** the app can ask the phone's lock (newer app) and the phone has a screen lock set */
export function lockAvailable() {
  const b = bridge();
  try {
    return !!b && typeof b.askScreenLock === 'function' && !!b.screenLockAvailable();
  } catch {
    return false;
  }
}
/** the app is able to ask, even if the phone has no screen lock set yet */
export const lockSupported = () => {
  const b = bridge();
  return !!b && typeof b.askScreenLock === 'function';
};

const key = () => `pm_mys_lock_${(getStoredEmail() || 'guest').toLowerCase()}`;
export const lockEnabled = () => {
  try {
    return localStorage.getItem(key()) === '1';
  } catch {
    return false;
  }
};
export const setLockEnabled = (on) => {
  try {
    if (on) localStorage.setItem(key(), '1');
    else localStorage.removeItem(key());
  } catch {
    /* not remembered */
  }
  if (!on) unlocked = false;
};

let unlocked = false;
let hiddenAt = 0;
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > KEEP) unlocked = false;
  });
}
export const isUnlocked = () => unlocked;
export const markUnlocked = () => {
  unlocked = true;
};
export const relock = () => {
  unlocked = false;
};

/** shows the phone's lock screen; resolves true when the student passed it */
export function askLock() {
  return new Promise((resolve) => {
    const b = bridge();
    if (!b || typeof b.askScreenLock !== 'function') {
      resolve(false);
      return;
    }
    const prev = window.__pmScreenLock;
    window.__pmScreenLock = (ok) => {
      window.__pmScreenLock = prev;
      if (ok) unlocked = true;
      resolve(!!ok);
    };
    try {
      b.askScreenLock('My Store');
    } catch {
      window.__pmScreenLock = prev;
      resolve(false);
    }
  });
}
