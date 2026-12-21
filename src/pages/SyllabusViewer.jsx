/** A syllabus file, opened full screen with the same header as the PDF reader / micro format. No download button. */
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { createZoomController, renderPdfDocument } from '../lib/pdfViewer';
import './Watch.css'; // the reader's header and pages
import './SyllabusViewer.css';

const THEME_KEY = 'pm_reader_dark';
const readDark = () => {
  try {
    return localStorage.getItem(THEME_KEY) === '1';
  } catch {
    return false;
  }
};

/** Props: name, file (Blob of an uploaded PDF) or driveId (Google Drive file) or image (address), backLabel, onClose. */
export default function SyllabusViewer({ name, file, driveId, image, backLabel = 'Syllabus', onClose }) {
  const scrollRef = useRef(null);
  const pagesRef = useRef(null);
  const [dark, setDark] = useState(readDark);
  const [status, setStatus] = useState(file ? 'loading' : 'ready');
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // the phone's Back button closes the viewer only
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    let pushed = false;
    const onPop = () => {
      pushed = false;
      closeRef.current();
    };
    const timer = setTimeout(() => {
      window.history.pushState({ ...window.history.state, syView: true }, '');
      pushed = true;
      window.addEventListener('popstate', onPop);
    }, 0);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('popstate', onPop);
      document.body.style.overflow = prev;
      if (pushed && window.history.state?.syView) window.history.back();
    };
  }, []);

  useEffect(() => {
    if (!file) return undefined;
    let cancelled = false;
    let viewer = null;
    const pages = pagesRef.current;
    const scrollArea = scrollRef.current;
    const zoom = createZoomController({ scrollArea, zoomTarget: pages, onZoomEnd: () => viewer?.reRenderZoom?.() });
    pages.replaceChildren();
    (async () => {
      try {
        const data = await file.arrayBuffer();
        if (cancelled) return;
        viewer = await renderPdfDocument({ data, container: pages, scrollArea, zoom, isCancelled: () => cancelled, onFirstPage: () => setStatus('ready') });
      } catch {
        if (!cancelled) setStatus('error');
      }
    })();
    return () => {
      cancelled = true;
      viewer?.destroy?.();
      zoom.destroy();
    };
  }, [file]);

  // a photo zooms like a PDF page: pinch with two fingers, double-tap, or Ctrl + wheel
  useEffect(() => {
    if (!image || !scrollRef.current || !pagesRef.current) return undefined;
    const zoom = createZoomController({ scrollArea: scrollRef.current, zoomTarget: pagesRef.current });
    return () => zoom.destroy();
  }, [image]);

  const toggleDark = () =>
    setDark((d) => {
      try {
        localStorage.setItem(THEME_KEY, d ? '0' : '1');
      } catch {
        /* private mode */
      }
      return !d;
    });

  return createPortal(
    <div className={`rd-root sv-root${dark ? ' is-dark' : ''}`} role="dialog" aria-modal="true" aria-label={name} onContextMenu={(e) => e.preventDefault()}>
      <header className="rd-header">
        <div className="rd-header-start">
          <button type="button" className="rd-back" aria-label={`Back to ${backLabel}`} onClick={onClose}>
            <span className="rd-back-icon" aria-hidden="true">
              <ion-icon name="chevron-back-outline"></ion-icon>
            </span>
            <span>{backLabel}</span>
          </button>
        </div>
        <div className="rd-brand">
          PREM<em>ium</em> Mind
          <span>{name}</span>
        </div>
        <div className="rd-header-end">
          <button type="button" className="rd-theme" aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} aria-pressed={dark} onClick={toggleDark}>
            <ion-icon name={dark ? 'sunny-outline' : 'moon-outline'}></ion-icon>
          </button>
        </div>
      </header>

      {status !== 'ready' && (
        <div className={`rd-loader ${status === 'error' ? 'is-error' : ''}`}>
          {status === 'loading' && <div className="rd-spinner" />}
          <p>{status === 'error' ? 'Could not open this PDF.' : 'Opening PDF…'}</p>
        </div>
      )}

      {driveId ? (
        // no "allow-popups": Drive cannot open a new window, so the student stays inside the app
        <iframe className="sv-frame" src={`https://drive.google.com/file/d/${driveId}/preview`} title={name} sandbox="allow-scripts allow-same-origin allow-forms" />
      ) : image ? (
        <div className="rd-scroll" ref={scrollRef}>
          <div className="rd-pages" ref={pagesRef}>
            <img className="sv-image" src={image} alt={name} draggable={false} />
          </div>
        </div>
      ) : (
        <div className="rd-scroll" ref={scrollRef}>
          <div className="rd-pages" ref={pagesRef} />
        </div>
      )}
    </div>,
    document.body
  );
}
