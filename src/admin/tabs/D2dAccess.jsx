/** D2D PYQ access: type a student's Gmail and every year of the D2D PYQ page opens for that account. */
import React, { useState } from 'react';
import { adminGet, adminPost } from '../api';
import { Empty, ErrorBox, Loading, fmtDate, useLoad, useUi } from '../ui';

export default function D2dAccess() {
  const { toast, confirm } = useUi();
  const { data, error, loading, reload } = useLoad(() => adminGet('d2d_pyq.php'));
  const [email, setEmail] = useState('');
  const [find, setFind] = useState('');
  const [busy, setBusy] = useState(false);

  const call = async (body, okText) => {
    setBusy(true);
    try {
      await adminPost('d2d_pyq.php', body);
      toast(okText);
      reload();
      return true;
    } catch (e) {
      toast(e.message, 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const give = async (e) => {
    e.preventDefault();
    const address = email.trim().toLowerCase();
    if (!address || busy) return;
    if (await call({ action: 'add', email: address }, `${address} now has full access`)) setEmail('');
  };

  const remove = async (address) => {
    const ok = await confirm({
      title: `Remove access of ${address}?`,
      text: 'Only the free year (2026) stays open for this account. Access that came with a bought product is not changed here.',
      confirmText: 'Remove',
      danger: true,
    });
    if (ok) await call({ action: 'remove', email: address }, `Access removed from ${address}`);
  };

  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (loading && !data) return <Loading />;

  const rows = data.rows || [];
  const needle = find.trim().toLowerCase();
  const shown = needle ? rows.filter((r) => r.email.includes(needle)) : rows;

  return (
    <>
      <form className="adm-card" onSubmit={give}>
        <div className="adm-section-head">
          <h4>Give full access</h4>
          <span className="adm-hint">Use the same Gmail the student logs in with. All years (2017–2026) open at once; everybody else gets 2026 only.</span>
        </div>
        <div className="adm-field">
          <label htmlFor="d2d_email">Student&apos;s Gmail</label>
          <input id="d2d_email" type="email" className="adm-input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="student@gmail.com" autoComplete="off" required />
        </div>
        <div className="adm-row end">
          <button type="submit" className="adm-btn" disabled={busy || !email.trim()}>
            Give access
          </button>
        </div>
      </form>

      <div className="adm-card" style={{ marginTop: 16 }}>
        <div className="adm-section-head">
          <h4>Has full access</h4>
          <span className="adm-hint">{rows.length} email(s). Students who bought a product with &ldquo;Gives D2D PYQ access&rdquo; ON have it automatically and are not listed here.</span>
        </div>
        {rows.length > 8 && (
          <input className="adm-input" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search email" aria-label="Search email" />
        )}
        {!shown.length ? (
          <Empty text={needle ? 'No email matches.' : 'No email added yet.'} />
        ) : (
          shown.map((r) => (
            <div key={r.email} className="adm-flagrow">
              <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                <b>{r.email}</b>
                <span className="adm-hint">
                  Added {fmtDate(r.granted_at)}
                  {r.has_account === false ? ' · No account with this email yet — check the spelling' : ''}
                </span>
              </div>
              <button className="adm-btn danger small" disabled={busy} onClick={() => remove(r.email)}>
                Remove
              </button>
            </div>
          ))
        )}
      </div>
    </>
  );
}
