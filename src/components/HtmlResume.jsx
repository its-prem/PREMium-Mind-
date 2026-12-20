import React, { useEffect, useState } from 'react';
import { SITE_API } from '../lib/api';
import { buildSrcdoc } from '../lib/htmlResume';
import './HtmlResume.css';

/** One A4 page of a HTML design. sandbox="" : no script, no form, no link can do anything in it. */
export function HtmlResumeFrame({ html, data, accent }) {
  return <iframe className="rs-html" title="Resume" sandbox="" srcDoc={buildSrcdoc(html, data, accent)} />;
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
export default function HtmlResume({ id, data, accent, fallback }) {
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
  return <HtmlResumeFrame html={result.html} data={data} accent={accent} />;
}
