/**
 * Leak check: every Micro sheet a student opens carries a small code in its corners. Type it here to see whose it is,
 * then block that student (the account can no longer log in or use the website).
 */
import React, { useState } from 'react';
import { adminPost } from '../api';
import { useUi } from '../ui';
import { bitsToCode, codeToBits, zwExtract } from '../../lib/traceMark';
import { decodeDots } from '../../lib/dotDecode';

export default function LeakCheck() {
  const { toast, confirm } = useUi();
  const [code, setCode] = useState('');
  const [student, setStudent] = useState(null);
  const [reason, setReason] = useState('Shared the Micro sheet');
  const [busy, setBusy] = useState(false);
  const [pasted, setPasted] = useState('');
  const [note, setNote] = useState('');

  const decode = async (e, given) => {
    e?.preventDefault();
    const use = given || code;
    if (!use.trim()) return;
    setBusy(true);
    setStudent(null);
    try {
      const data = await adminPost('trace.php', { code: use });
      setStudent(data.student);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  // a copied text: the invisible mark inside it
  const fromText = async () => {
    const found = zwExtract(pasted);
    if (!found) {
      setNote('No hidden code found in this text. The text must be copied straight from the page, not typed again or sent through an app that cleans it.');
      return;
    }
    setNote(`Hidden code found: ${found}`);
    setCode(found);
    await decode(null, found);
  };

  // a picture of the page: the faint dots
  const fromPicture = async (file) => {
    if (!file) return;
    setBusy(true);
    setNote('Reading the picture…');
    try {
      const list = await decodeDots(file);
      if (!list.length) {
        setNote('No dot code could be read. The picture must be big and sharp (a full-size screenshot or a page of the downloaded PDF). Try the printed code in the corner instead.');
        return;
      }
      setNote(`Dot code found: ${list[0]}${list.length > 1 ? ` (and ${list.length - 1} other reading(s))` : ''}`);
      setCode(list[0]);
      // the server knows which reading is a real code of ours; a misread letter is tried with one wrong bit as well
      const tries = [];
      list.slice(0, 6).forEach((c) => {
        tries.push(c);
        const bits = codeToBits(c);
        for (let k = 0; k < 60; k += 1) tries.push(bitsToCode(`${bits.slice(0, k)}${bits[k] === '1' ? '0' : '1'}${bits.slice(k + 1)}`));
      });
      let ok = false;
      try {
        const data = await adminPost('trace.php', { code: list[0], codes: tries.slice(0, 399) });
        setStudent(data.student);
        ok = true;
      } catch {
        /* none of them is ours */
      }
      if (!ok) setNote('Dots were found but they are not one of our codes. The picture may be too small or blurry.');
    } catch {
      setNote('This picture could not be opened.');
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

      <div className="adm-section-head" style={{ marginTop: 18 }}>
        <h4>No code visible? Use the hidden ones</h4>
        <span className="adm-hint">Paste the text that was shared (copied from the page), or open a big, sharp picture of a page: the hidden code is read for you.</span>
      </div>
      <div className="adm-form-grid">
        <div className="adm-field full">
          <label htmlFor="lk_text">Shared text</label>
          <textarea id="lk_text" className="adm-textarea" rows={4} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="Paste the copied questions here" />
        </div>
        <div className="adm-row end full">
          <button type="button" className="adm-btn" disabled={busy || !pasted.trim()} onClick={fromText}>Read the hidden text code</button>
        </div>
        <div className="adm-field full">
          <label htmlFor="lk_pic">Picture of a page</label>
          <input id="lk_pic" type="file" accept="image/*" className="adm-input" disabled={busy} onChange={(e) => { fromPicture(e.target.files[0]); e.target.value = ''; }} />
        </div>
      </div>
      {note && <p className="adm-hint" role="status">{note}</p>}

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
