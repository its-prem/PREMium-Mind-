/**
 * Leak check: every Micro sheet a student opens carries a small code in its corners. Type it here to see whose it is,
 * then block that student (the account can no longer log in or use the website).
 */
import React, { useState } from 'react';
import { adminPost } from '../api';
import { useUi } from '../ui';

export default function LeakCheck() {
  const { toast, confirm } = useUi();
  const [code, setCode] = useState('');
  const [student, setStudent] = useState(null);
  const [reason, setReason] = useState('Shared the Micro sheet');
  const [busy, setBusy] = useState(false);

  const decode = async (e) => {
    e?.preventDefault();
    if (!code.trim()) return;
    setBusy(true);
    setStudent(null);
    try {
      const data = await adminPost('trace.php', { code });
      setStudent(data.student);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const block = async () => {
    const ok = await confirm({
      title: `Block ${student.name || student.email}?`,
      text: 'This account can no longer log in or use the website. You can unblock it later in Students.',
      confirmText: 'Block',
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await adminPost('students.php', { action: 'block_user', email: student.email, reason: reason.trim() });
      setStudent({ ...student, blocked: true });
      toast('Student blocked');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="adm-card">
      <div className="adm-section-head">
        <h4>Whose Micro sheet is this?</h4>
        <span className="adm-hint">Look in the corners of the shared screenshot or photo: a tiny grey code like K7M2-9QXA-TR4B. Type it below.</span>
      </div>
      <form className="adm-form-grid" onSubmit={decode}>
        <div className="adm-field full">
          <label htmlFor="lk_code">Code from the corner</label>
          <input id="lk_code" className="adm-input" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="K7M2-9QXA-TR4B" maxLength={20} autoComplete="off" spellCheck={false} />
        </div>
        <div className="adm-row end full">
          <button type="submit" className="adm-btn primary" disabled={busy || !code.trim()}>Find the student</button>
        </div>
      </form>

      {student && (
        <div className="adm-card" style={{ marginTop: 16 }}>
          <div className="adm-section-head">
            <h4>{student.name || 'No name'}</h4>
            {student.blocked && <span className="adm-chip">Already blocked</span>}
          </div>
          <p className="adm-hint">{student.email}{student.phone ? ` · ${student.phone}` : ''}</p>
          {!student.blocked && (
            <>
              <div className="adm-field full">
                <label htmlFor="lk_why">Reason (only you see it)</label>
                <input id="lk_why" className="adm-input" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} />
              </div>
              <div className="adm-row end">
                <button type="button" className="adm-btn danger" onClick={block} disabled={busy}>Block this student</button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
