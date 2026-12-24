/** Phone alerts: who gets them, the automatic check for new JUT notices, a test, and your own message to everyone. */
import React, { useState } from 'react';
import { adminGet, adminPost } from '../api';
import Icon from '../Icon';
import { Empty, ErrorBox, Loading, Switch, useLoad, useUi } from '../ui';
import { enablePush, pushEndpoint, pushSupported } from '../../lib/webPush';
import '../admin-pro.css';

const PAGES = [
  ['/notices', 'Notices'],
  ['/', 'Home page'],
  ['/syllabus', 'Syllabus'],
  ['/tools', 'Free tools'],
];
const BY = { cron: 'by the cron job', visit: 'when a visitor opened the notices', admin: 'by you' };
const BLANK = { head: '', title: '', url: '/notices' };

const when = (seconds) =>
  new Date(seconds * 1000).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export default function Alerts() {
  const { toast, confirm } = useUi();
  const loaded = useLoad(() => adminGet('push.php'));
  const [answer, setAnswer] = useState(null);
  const [form, setForm] = useState(BLANK);
  const [busy, setBusy] = useState('');
  const data = answer || loaded.data;

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const run = async (name, body, done) => {
    setBusy(name);
    try {
      const r = await adminPost('push.php', typeof body === 'function' ? await body() : body);
      setAnswer(r);
      toast(r.message || done);
      return true;
    } catch (e) {
      toast(e.message, 'error');
      return false;
    } finally {
      setBusy('');
    }
  };

  const test = () =>
    run('test', async () => {
      if (!pushSupported()) throw new Error('This browser cannot show alerts.');
      if ((await enablePush()) !== 'on') throw new Error('Notifications are blocked for this website. Allow them in the browser settings.');
      return { action: 'test', endpoint: await pushEndpoint() };
    });

  const send = async (e) => {
    e.preventDefault();
    if (!form.head.trim() || !form.title.trim()) return toast('Write a heading and a message.', 'error');
    const ok = await confirm({
      title: `Send to ${data.subs} ${data.subs === 1 ? 'person' : 'people'}?`,
      text: `"${form.head.trim()}": ${form.title.trim()} It cannot be taken back.`,
      confirmText: 'Send now',
    });
    if (ok && (await run('send', { action: 'send', ...form }))) setForm(BLANK);
  };

  if (loaded.loading) return <Loading />;
  if (loaded.error) return <ErrorBox error={loaded.error} onRetry={loaded.reload} />;

  const cronOk = data.run?.cron && Date.now() / 1000 - data.run.cron < 3 * 3600;
  const last = data.log[0];

  return (
    <>
      <div className="adm-grid adm-al-stats">
        <div className="adm-card adm-stat">
          <div className="adm-stat-ico violet"><Icon name="users" size={20} /></div>
          <div>
            <span>Alerts switched on</span>
            <b>{data.subs}</b>
          </div>
        </div>
        <div className="adm-card adm-stat">
          <div className="adm-stat-ico blue"><Icon name="clock" size={20} /></div>
          <div>
            <span>Last check of JUT</span>
            <b>{data.run ? when(data.run.at) : 'Not yet'}</b>
          </div>
        </div>
        <div className="adm-card adm-stat">
          <div className="adm-stat-ico green"><Icon name="bell" size={20} /></div>
          <div>
            <span>Last alert</span>
            <b>{last ? when(last.at) : 'None yet'}</b>
          </div>
        </div>
      </div>

      <div className="adm-card adm-nb-card">
        <div className="adm-section-head">
          <h4>New JUT notices</h4>
          <span className="adm-hint">Students switch alerts on with the button on the Notices page.</span>
        </div>
        <div className="adm-flagrows">
          <div className={`adm-flagrow${data.auto ? ' on' : ''}`}>
            <div>
              <b>Send an alert by itself</b>
              <span className="adm-hint">Everyone is told when JUT posts something new</span>
            </div>
            <div className="adm-row adm-nb-switch">
              <span className={`adm-chip ${data.auto ? 'ok' : 'bad'}`}>{data.auto ? 'On' : 'Off'}</span>
              <Switch
                checked={data.auto}
                disabled={!!busy}
                onChange={(v) => run('auto', { action: 'auto', on: v ? 1 : 0 }, `Alerts for new notices are ${v ? 'ON' : 'OFF'}`)}
                label="Send an alert by itself"
              />
            </div>
          </div>
          <div className="adm-flagrow">
            <div>
              <b>Look for new notices now</b>
              <span className="adm-hint">{data.run ? `${data.run.text} (${when(data.run.at)}, ${BY[data.run.by] || data.run.by})` : 'JUT was not checked yet. The first check only remembers the notices of today.'}</span>
            </div>
            <button type="button" className="adm-btn small" disabled={!!busy} onClick={() => run('check', { action: 'check' })}>
              {busy === 'check' ? 'Checking…' : 'Check now'}
            </button>
          </div>
          <div className="adm-flagrow">
            <div>
              <b>Test on this device</b>
              <span className="adm-hint">Only you get it. It repeats the words of the last alert.</span>
            </div>
            <button type="button" className="adm-btn small ghost" disabled={!!busy} onClick={test}>
              {busy === 'test' ? 'Sending…' : 'Send test'}
            </button>
          </div>
        </div>
      </div>

      <form className="adm-card adm-nb-card" onSubmit={send}>
        <div className="adm-section-head">
          <h4>Your own message</h4>
          <span className="adm-hint">It goes to everyone who switched alerts on.</span>
        </div>
        <div className="adm-form-grid">
          <div className="adm-field">
            <label htmlFor="al_head">Heading</label>
            <input id="al_head" className="adm-input" value={form.head} onChange={set('head')} maxLength={80} />
          </div>
          <div className="adm-field">
            <label htmlFor="al_url">A tap opens</label>
            <select id="al_url" className="adm-select" value={form.url} onChange={set('url')}>
              {PAGES.map(([url, label]) => (
                <option key={url} value={url}>{label}</option>
              ))}
            </select>
          </div>
          <div className="adm-field full">
            <label htmlFor="al_title">Message</label>
            <textarea id="al_title" className="adm-textarea" rows={2} value={form.title} onChange={set('title')} maxLength={200} />
          </div>
        </div>
        <button className="adm-btn" type="submit" disabled={!!busy || !data.subs}>
          {busy === 'send' ? 'Sending…' : data.subs ? 'Send to everyone' : 'Nobody has alerts on yet'}
        </button>
      </form>

      <div className="adm-card adm-nb-card">
        <div className="adm-section-head">
          <h4>Sent alerts</h4>
        </div>
        {!data.log.length && <Empty text="No alert was sent yet." />}
        <div className="adm-flagrows">
          {data.log.map((n) => (
            <div key={n.at} className="adm-flagrow">
              <div>
                <b>{n.count > 1 ? `${n.title} (+${n.count - 1} more)` : n.title}</b>
                <span className="adm-hint">{when(n.at)} | {n.by === 'you' ? 'Your message' : 'JUT notice'}</span>
              </div>
              <span className="adm-chip grey">{n.sent} sent</span>
            </div>
          ))}
        </div>
      </div>

      <div className="adm-card adm-nb-card">
        <div className="adm-section-head">
          <h4>Checking every 30 minutes</h4>
          <span className={`adm-chip ${cronOk ? 'ok' : 'warn'}`}>{cronOk ? 'Cron job is running' : 'Cron job not set'}</span>
        </div>
        <p className="adm-hint">
          Without it JUT is checked only when somebody opens the notices. In Hostinger open Advanced, Cron Jobs, choose every 30 minutes and paste this:
        </p>
        <div className="adm-al-cmd">
          <code>{data.cron_command}</code>
          <button
            type="button"
            className="adm-btn small ghost"
            onClick={() => navigator.clipboard.writeText(data.cron_command).then(() => toast('Copied'), () => toast('Could not copy. Select the text yourself.', 'error'))}
          >
            <Icon name="copy" size={15} /> Copy
          </button>
        </div>
      </div>
    </>
  );
}
