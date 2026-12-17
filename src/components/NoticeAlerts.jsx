/** "Tell me about new notices" switch on the notices page. */
import React, { useEffect, useState } from 'react';
import { disablePush, enablePush, isPushOn, pushSupported } from '../lib/webPush';
import './NoticeAlerts.css';

export default function NoticeAlerts() {
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (pushSupported()) isPushOn().then(setOn).catch(() => {});
  }, []);

  if (!pushSupported()) return null;

  const toggle = async () => {
    setBusy(true);
    setNote('');
    try {
      if (on) {
        await disablePush();
        setOn(false);
      } else if ((await enablePush()) === 'on') {
        setOn(true);
      } else {
        setNote('Notifications are blocked. Allow them for this site in your browser settings.');
      }
    } catch {
      setNote('Could not turn on notifications. Please try again.');
    }
    setBusy(false);
  };

  return (
    <div className="na-box">
      <ion-icon name="notifications-outline"></ion-icon>
      <span>
        <b>Notice alerts</b>
        <small>{note || (on ? 'You will be told about every new notice' : 'Get a notification when JUT posts a notice')}</small>
      </span>
      <button type="button" role="switch" aria-checked={on} aria-label="Notice alerts" className={on ? 'is-on' : ''} disabled={busy} onClick={toggle}>
        <i />
      </button>
    </div>
  );
}
