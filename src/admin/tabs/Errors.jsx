/** Error report: is the server answering now, and what broke for visitors (server/admin/errors.php). */
import React, { useCallback, useEffect, useState } from 'react';
import { adminGet, adminPost } from '../api';
import { Empty, ErrorBox, Loading, fmtDate, useLoad, useUi } from '../ui';
import { SITE_API } from '../../lib/api';
import '../admin-pro.css';

const CHECKS = [
  ['Server and database', 'maintenance_status.php'],
  ['Store products', 'api.php'],
  ['Syllabus', 'syllabus.php'],
  ['Notices', 'own_notices.php'],
  ['Error report', 'error_report.php'],
];
const KINDS = { crash: 'Page crashed', script: 'Script error', server: 'Server error', network: 'Connection broke', slow: 'Very slow', load: 'File did not load' };
const SLOW = 5000;

/** Asks one server file, from this browser, right now. */
async function ping(file) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  const started = Date.now();
  try {
    const res = await fetch(`${SITE_API}/${file}?t=${started}`, { signal: ctrl.signal, cache: 'no-store', mode: 'cors', credentials: 'omit' });
    const ms = Date.now() - started;
    // error_report.php only takes POST, so "405" means it is there
    const up = res.ok || (file === 'error_report.php' && res.status === 405);
    if (up) await res.text();
    return { up, ms, note: up ? '' : `answered ${res.status}` };
  } catch {
    return { up: false, ms: Date.now() - started, note: ctrl.signal.aborted ? 'no answer in 30 seconds' : 'could not connect (or the file is not uploaded)' };
  } finally {
    clearTimeout(timer);
  }
}

function Health() {
  const [result, setResult] = useState({});
  const [busy, setBusy] = useState(false);
  const run = useCallback(async () => {
    setBusy(true);
    setResult({});
    await Promise.all(CHECKS.map(async ([, file]) => {
      const r = await ping(file);
      setResult((old) => ({ ...old, [file]: r }));
    }));
    setBusy(false);
  }, []);
  useEffect(() => {
    run();
  }, [run]);

  return (
    <div className="adm-card">
      <div className="adm-section-head">
        <h4>Connection check</h4>
        <button type="button" className="adm-btn ghost small" onClick={run} disabled={busy}>
          {busy ? 'Checking…' : 'Check again'}
        </button>
      </div>
      <div className="adm-er-checks">
        {CHECKS.map(([label, file]) => {
          const r = result[file];
          const tone = !r ? 'grey' : !r.up ? 'bad' : r.ms > SLOW ? 'warn' : 'ok';
          return (
            <div key={file} className="adm-er-check">
              <span>
                <b>{label}</b>
                <small>{r && (r.note || `${(r.ms / 1000).toFixed(1)} seconds`)}</small>
              </span>
              <span className={`adm-chip ${tone}`}>{!r ? 'Checking' : !r.up ? 'Down' : r.ms > SLOW ? 'Slow' : 'Working'}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function Errors() {
  const { toast, confirm } = useUi();
  const list = useLoad(() => adminGet('errors.php'));
  const [items, setItems] = useState([]);
  const [view, setView] = useState('open');

  useEffect(() => {
    if (list.data?.errors) setItems(list.data.errors);
  }, [list.data]);

  const act = async (action, id) => {
    try {
      const r = await adminPost('errors.php', { action, id });
      setItems(r.errors);
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const remove = async (id) => {
    if (await confirm({ title: 'Delete this entry?', confirmText: 'Delete', danger: true })) act('delete', id);
  };

  const isFixed = (e) => Number(e.fixed) === 1;
  const shown = items.filter((e) => isFixed(e) === (view === 'fixed'));
  const open = items.filter((e) => !isFixed(e)).length;
  const at = (seconds) => fmtDate(new Date(Number(seconds) * 1000).toISOString());

  return (
    <>
      <Health />

      <div className="adm-card adm-nb-card">
        <div className="adm-section-head">
          <h4>What broke for visitors</h4>
          <div className="adm-row">
            <button type="button" className={`adm-btn small ${view === 'open' ? '' : 'ghost'}`} onClick={() => setView('open')}>
              Open ({open})
            </button>
            <button type="button" className={`adm-btn small ${view === 'fixed' ? '' : 'ghost'}`} onClick={() => setView('fixed')}>
              Fixed ({items.length - open})
            </button>
            <button type="button" className="adm-btn ghost small" onClick={list.reload}>
              Refresh
            </button>
            {view === 'fixed' && shown.length > 0 && (
              <button type="button" className="adm-btn ghost small" onClick={() => act('clear_fixed', 0)}>
                Clear all
              </button>
            )}
          </div>
        </div>

        {list.loading && <Loading />}
        {list.error && <ErrorBox error={list.error} onRetry={list.reload} />}
        {!list.loading && !list.error && !shown.length && <Empty text={view === 'open' ? 'Nothing is broken. No open errors.' : 'No fixed entries.'} />}
        <div className="adm-er-list">
          {shown.map((e) => (
            <div key={e.id} className="adm-er-item">
              <div className="adm-er-top">
                <span className={`adm-chip ${e.kind === 'slow' ? 'warn' : 'bad'}`}>{KINDS[e.kind] || e.kind}</span>
                <span className="adm-hint">{e.hits} times · last {at(e.last_seen)}</span>
              </div>
              <b>{e.message}</b>
              <span className="adm-hint">Page: {e.page || '/'} · {e.device} · first {at(e.first_seen)}</span>
              {e.detail && (
                <details>
                  <summary>Details</summary>
                  <pre>{e.detail}</pre>
                </details>
              )}
              <div className="adm-row">
                {!isFixed(e) && (
                  <button type="button" className="adm-btn small" onClick={() => act('fix', e.id)}>
                    Mark fixed
                  </button>
                )}
                <button type="button" className="adm-btn ghost small" onClick={() => remove(e.id)}>
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
