import React, { useEffect, useRef, useState } from 'react';
import { SITE_API } from '../lib/api';
import { buildSrcdoc } from '../lib/htmlResume';
import './HtmlResume.css';

/**
 * One A4 page of a HTML design. The sandbox has no "allow-scripts": no script, form or link can do anything in it.
 * "allow-same-origin" only lets this website read the page (to change its text without a reload and for click-to-edit).
 */
export function HtmlResumeFrame({ html, data, accent, editable = false }) {
  const page = buildSrcdoc(html, data, accent, editable);
  const [first] = useState(page); // the frame loads once; later changes are written into it, so it does not blink
  const frame = useRef(null);
  const latest = useRef(page);

  const write = () => {
    const doc = frame.current?.contentDocument;
    if (!doc?.body?.hasChildNodes()) return; // not loaded yet: onLoad writes it
    const next = new DOMParser().parseFromString(latest.current, 'text/html');
    doc.head.innerHTML = next.head.innerHTML;
    doc.body.innerHTML = next.body.innerHTML;
  };

  useEffect(() => {
    latest.current = page;
    write();
  }, [page]);

  return <iframe ref={frame} className="rs-html" title="Resume" sandbox="allow-same-origin" srcDoc={first} onLoad={() => latest.current !== first && write()} />;
}

const cache = new Map();

function load(id) {
  if (!cache.has(id)) {
    const request = fetch(`${SITE_API}/resume_templates.php?id=${encodeURIComponent(id)}`)
      .then((res) => res.json())
      .then((json) => {
        if (json.status !== 'success') throw new Error('missing');
        return json.template.html;
      });
    request.catch(() => cache.delete(id)); // try again the next time
    cache.set(id, request);
  }
  return cache.get(id);
}

/** A design saved by the admin. `fallback` is drawn when it was deleted or cannot be loaded. */
export default function HtmlResume({ id, data, accent, editable, fallback }) {
  const [result, setResult] = useState({ id: '', html: null });

  useEffect(() => {
    let dead = false;
    load(id).then(
      (html) => !dead && setResult({ id, html }),
      () => !dead && setResult({ id, html: null })
    );
    return () => {
      dead = true;
    };
  }, [id]);

  if (result.id !== id) return <div className="rs-doc" />;
  if (result.html === null) return fallback;
  return <HtmlResumeFrame key={id} html={result.html} data={data} accent={accent} editable={editable} />;
}
