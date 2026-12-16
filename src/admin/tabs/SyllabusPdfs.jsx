/** Official syllabus of every branch: upload a PDF or paste a Google Drive link. Students open it inside the Syllabus page. */
import React, { useState } from 'react';
import { adminPost } from '../api';
import { useUi } from '../ui';
import { BRANCHES } from '../../data/syllabus';

export default function SyllabusPdfs({ pdfs, onChange }) {
  const { toast, confirm } = useUi();
  const [branch, setBranch] = useState(BRANCHES[0].id);
  const [type, setType] = useState('pdf'); // 'pdf' | 'drive'
  const [file, setFile] = useState(null);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const added = BRANCHES.filter((b) => pdfs[b.id]);

  const send = async (id, fields, done) => {
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('branch', id);
      Object.entries(fields).forEach(([k, val]) => fd.append(k, val));
      await adminPost('syllabus.php', fd);
      toast(done);
      setFile(null);
      setUrl('');
      onChange();
    } catch (e) {
      toast(e.message, 'error');
    }
    setBusy(false);
  };

  const save = (e) => {
    e.preventDefault();
    if (type === 'pdf') {
      if (!file) return toast('Choose a PDF file first.', 'error');
      return send(branch, { action: 'pdf_upload', pdf_file: file }, 'PDF uploaded');
    }
    if (!url.trim()) return toast('Paste the Drive link first.', 'error');
    return send(branch, { action: 'link_save', url: url.trim() }, 'Drive link saved');
  };

  const remove = async (b) => {
    const ok = await confirm({ title: `Remove the ${b.title} syllabus?`, text: 'Students will no longer be able to open it.', confirmText: 'Remove', danger: true });
    if (ok) send(b.id, { action: 'pdf_delete' }, 'Removed');
  };

  return (
    <div className="adm-card" style={{ marginBottom: 16 }}>
      <div className="adm-section-head">
        <h4>Syllabus PDF of each branch</h4>
        <span className="adm-hint">Students see a “View PDF” button on the Syllabus page. Saving again for a branch replaces the old one.</span>
      </div>
      <form className="adm-form-grid" onSubmit={save}>
        <div className="adm-field">
          <label htmlFor="sp_branch">Branch</label>
          <select id="sp_branch" className="adm-select" value={branch} onChange={(e) => setBranch(e.target.value)}>
            {BRANCHES.map((b) => (
              <option key={b.id} value={b.id}>{b.title}</option>
            ))}
          </select>
        </div>
        <div className="adm-field">
          <label htmlFor="sp_type">Add as</label>
          <select id="sp_type" className="adm-select" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="pdf">PDF upload</option>
            <option value="drive">Google Drive link</option>
          </select>
        </div>
        <div className="adm-field full">
          {type === 'pdf' ? (
            <>
              <label htmlFor="sp_file">PDF file (max 30 MB)</label>
              <input key={file ? 'f' : 'empty'} id="sp_file" type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files[0] || null)} />
            </>
          ) : (
            <>
              <label htmlFor="sp_url">Drive share link</label>
              <input id="sp_url" className="adm-input" type="url" placeholder="https://drive.google.com/file/d/…" value={url} onChange={(e) => setUrl(e.target.value)} />
              <span className="adm-hint">In Drive: Share, then “Anyone with the link”. Otherwise students cannot open it.</span>
            </>
          )}
        </div>
        <div className="adm-field full">
          <div>
            <button className="adm-btn" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
          </div>
        </div>
      </form>
      <div className="adm-flagrows">
        {!added.length && <span className="adm-hint">Nothing added yet.</span>}
        {added.map((b) => (
          <div key={b.id} className="adm-flagrow">
            <div>
              <b>{b.title}</b>
              <span className="adm-hint">{pdfs[b.id].drive ? 'Google Drive link' : 'Uploaded PDF'}</span>
            </div>
            <button type="button" className="adm-btn ghost small" disabled={busy} onClick={() => remove(b)}>Remove</button>
          </div>
        ))}
      </div>
    </div>
  );
}
