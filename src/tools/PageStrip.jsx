import React, { useEffect, useState } from 'react';
import PdfViewer from './PdfViewer';
import { pdfPages } from './shared';

/** The pages of a PDF in a row, right on the page; tap one to open it full screen. */
export default function PageStrip({ file, name, max = 12 }) {
  const [pages, setPages] = useState([]); // [{ n, url, w, h }]
  const [total, setTotal] = useState(0);
  const [open, setOpen] = useState(0);

  useEffect(() => {
    let dead = false;
    setPages([]);
    pdfPages(file, { max, width: 220, onTotal: (n) => !dead && setTotal(n), onPage: (p) => !dead && setPages((cur) => [...cur, p]), stopped: () => dead })
      .catch(() => {});
    return () => {
      dead = true;
    };
  }, [file, max]);

  if (!pages.length) return <div className="tl-strip is-empty" aria-hidden="true"><span /><span /><span /></div>;
  return (
    <>
      <div className="tl-strip">
        {pages.map((p) => (
          <button key={p.n} type="button" aria-label={`Open page ${p.n}`} onClick={() => setOpen(p.n)}>
            <img src={p.url} alt="" draggable="false" />
            <i>{p.n}</i>
          </button>
        ))}
        {total > pages.length && pages.length >= max && <em>+{total - pages.length} more</em>}
      </div>
      {open > 0 && <PdfViewer file={file} name={name} startPage={open} onClose={() => setOpen(0)} />}
    </>
  );
}

/** The first page before and after, side by side. */
export function BeforeAfter({ before, after }) {
  const [pics, setPics] = useState({});
  useEffect(() => {
    let dead = false;
    [['a', before], ['b', after]].forEach(([k, f]) => {
      pdfPages(f, { max: 1, width: 420, onPage: (p) => !dead && setPics((cur) => ({ ...cur, [k]: p.url })), stopped: () => dead }).catch(() => {});
    });
    return () => {
      dead = true;
    };
  }, [before, after]);
  return (
    <div className="tl-ba">
      <figure>{pics.a ? <img src={pics.a} alt="First page before" /> : <span />}<figcaption>Before</figcaption></figure>
      <figure>{pics.b ? <img src={pics.b} alt="First page after" /> : <span />}<figcaption>After</figcaption></figure>
    </div>
  );
}
