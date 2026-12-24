import React, { useEffect, useMemo, useRef, useState } from 'react';
import { downloadBlob } from '../lib/cdn';
import PdfViewer from './PdfViewer';
import { myStoreSupported, saveToMyStore } from '../lib/myStore';
import { DownloadIcon } from './shared';
import { sendTo } from './handoff';
import PageStrip, { BeforeAfter } from './PageStrip';

const PDF_NEXT = [['compress', 'Compress'], ['watermark', 'Watermark'], ['split', 'Split'], ['merge', 'Merge']];
const IMG_NEXT = [['image', 'Resize'], ['img2pdf', 'Make a PDF']];
const ONE_FILE = ['compress', 'split', 'image']; // these tools work on one file at a time

/** "Share" (WhatsApp, Drive...) and "use this file in the next tool". files: [{ blob, name }], from: the tool's own id */
export function MoreActions({ files, from, onMessage }) {
  const key = files.map((f) => f.name + f.blob.size).join('|');
  const asFiles = useMemo(() => files.map((f) => new File([f.blob], f.name, { type: f.blob.type })), [key]); // eslint-disable-line
  const canShare = useMemo(() => {
    try {
      return !!navigator.canShare?.({ files: asFiles });
    } catch {
      return false;
    }
  }, [asFiles]);

  const share = async () => {
    try {
      await navigator.share({ files: asFiles });
    } catch (e) {
      if (e.name !== 'AbortError') onMessage?.('Sharing did not work here. Please download the file instead.');
    }
  };

  const next = (files[0].blob.type === 'application/pdf' ? PDF_NEXT : IMG_NEXT).filter(
    ([id]) => id !== from && (files.length === 1 || !ONE_FILE.includes(id)),
  );

  return (
    <>
      {canShare && (
        <button type="button" className="tl-btn is-ghost tl-share" onClick={share}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 15V4m0 0L8 8m4-4 4 4M6 12v6a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-6" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Share
        </button>
      )}
      <div className="tl-next">
        <span>Use {files.length > 1 ? 'these' : 'it'} in</span>
        {next.map(([id, label]) => (
          <button key={id} type="button" className="tl-chipbtn" onClick={() => sendTo(id, files)}>{label}</button>
        ))}
      </div>
    </>
  );
}

/**
 * The finished file: what it is, its name (children = the name field), Download / Open / Share / My Store and the next tool.
 * before: optional, the original PDF, shown next to the new one.
 * onRename(newBase): optional, called when the name is edited in the full-screen viewer.
 */
export default function ResultActions({ files, from, title = 'Ready', info, before, onMessage, onRename, children }) {
  const [viewing, setViewing] = useState(false);
  const card = useRef(null);
  const file = files[0];
  const isPdf = file.blob.type === 'application/pdf';

  const [picture, setPicture] = useState('');
  useEffect(() => {
    if (!/^image\//.test(file.blob.type)) return undefined;
    const url = URL.createObjectURL(file.blob);
    setPicture(url);
    return () => URL.revokeObjectURL(url);
  }, [file.blob]);

  // the result is below the button that was tapped: bring it into view
  useEffect(() => {
    card.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  // keep the finished file on this device in My Store
  const saveHere = async () => {
    try {
      await saveToMyStore(file.blob, file.name);
      onMessage?.(`${file.name} saved to My Store.`);
    } catch (e) {
      onMessage?.(e.message || 'Could not save to My Store.');
    }
  };

  return (
    <div className="tl-ready" ref={card}>
      <p className="tl-ready-head" role="status">
        <ion-icon name="checkmark-circle"></ion-icon>
        <span><b>{title}</b>{info && <small>{info}</small>}</span>
      </p>
      {isPdf && (before ? <BeforeAfter before={before} after={file.blob} /> : <PageStrip file={file.blob} name={file.name} />)}
      {picture && <img className="tl-ready-pic" src={picture} alt="The finished picture" />}
      {children}
      <button
        type="button"
        className="tl-btn is-main is-download"
        onClick={() => {
          downloadBlob(file.blob, file.name);
          onMessage?.(`${file.name} downloaded.`);
        }}
      >
        <DownloadIcon /> Download
      </button>
      <div className="tl-ready-more">
        {isPdf && (
          <button type="button" className="tl-btn is-ghost" onClick={() => setViewing(true)}>
            <ion-icon name="expand-outline"></ion-icon> Open
          </button>
        )}
        {myStoreSupported() && (
          <button type="button" className="tl-btn is-ghost" onClick={saveHere}>
            <ion-icon name="folder-outline"></ion-icon> My Store
          </button>
        )}
        <MoreActions files={files} from={from} onMessage={onMessage} />
      </div>
      {viewing && <PdfViewer file={file.blob} name={file.name} onRename={onRename} onClose={() => setViewing(false)} />}
    </div>
  );
}
