/** Browser notifications for new JUT notices (website only; the Android app has no web push). */
import { SITE_API } from './api';
import { isNativeApp } from './session';

const API = `${SITE_API}/jut_push.php`;

export const pushSupported = () => !isNativeApp() && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const tell = async (action, endpoint) => {
  // text/plain keeps it a "simple" request (no extra preflight)
  const res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ action, endpoint }) });
  if (!res.ok) throw new Error('server');
};

const toBytes = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

const current = async () => {
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
};

export async function isPushOn() {
  return Notification.permission === 'granted' && !!(await current());
}

/** The address of this browser ('' = alerts are off here): the admin's test message goes only to it. */
export const pushEndpoint = async () => (pushSupported() ? (await current())?.endpoint || '' : '');

/** Returns 'on', or 'blocked' when the student said no. */
export async function enablePush() {
  if ((await Notification.requestPermission()) !== 'granted') return 'blocked';
  const res = await fetch(API);
  if (!res.ok) throw new Error('server');
  const { key } = await res.json();
  // never wait for ever: if the service worker cannot start, say so
  const reg = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_, fail) => setTimeout(() => fail(new Error('no service worker')), 8000)),
  ]);
  const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) }));
  await tell('subscribe', sub.endpoint);
  return 'on';
}

export async function disablePush() {
  const sub = await current();
  if (!sub) return;
  await tell('unsubscribe', sub.endpoint).catch(() => {});
  await sub.unsubscribe();
}
