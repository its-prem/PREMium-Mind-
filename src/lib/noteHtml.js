/** The notepad keeps a note as small, safe HTML (bold, italic, underline, heading, bullet and numbered lists). */
const ALLOWED = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'H2', 'UL', 'OL', 'LI', 'DIV', 'P', 'BR']);

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** keeps only the tags above, with no attributes at all */
export function sanitizeNoteHtml(html) {
  const doc = new DOMParser().parseFromString(`<body>${String(html || '')}</body>`, 'text/html');
  const out = document.createElement('div');
  const copy = (src, dst) => {
    src.childNodes.forEach((n) => {
      if (n.nodeType === 3) {
        dst.appendChild(document.createTextNode(n.nodeValue));
        return;
      }
      if (n.nodeType !== 1) return;
      const tag = n.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE') return;
      if (ALLOWED.has(tag)) {
        const el = document.createElement(tag.toLowerCase());
        dst.appendChild(el);
        copy(n, el);
      } else {
        copy(n, dst);
      }
    });
  };
  copy(doc.body, out);
  return out.innerHTML;
}

/** a note written before formatting existed (plain text) as HTML */
export const htmlFromText = (text) =>
  String(text || '')
    .split('\n')
    .map((l) => (l ? `<div>${esc(l)}</div>` : '<div><br></div>'))
    .join('');

/** the note as a list of blocks with styled pieces of text: [{ type: 'p' | 'h' | 'li', mark?, runs: [{ t, b, i, u }] }] */
export function htmlToBlocks(html) {
  const doc = new DOMParser().parseFromString(`<body>${html || ''}</body>`, 'text/html');
  const blocks = [];
  let cur = null;
  const flush = () => {
    if (cur && cur.runs.length) blocks.push(cur);
    cur = null;
  };
  const start = (type, extra = {}) => {
    flush();
    cur = { type, runs: [], ...extra };
  };
  const walk = (node, st) => {
    node.childNodes.forEach((n) => {
      if (n.nodeType === 3) {
        if (!cur) start('p');
        cur.runs.push({ t: n.nodeValue, ...st });
        return;
      }
      if (n.nodeType !== 1) return;
      const tag = n.tagName;
      if (tag === 'BR') {
        if (!cur) start('p');
        cur.runs.push({ t: '\n', ...st });
        return;
      }
      const s = { ...st };
      if (tag === 'B' || tag === 'STRONG') s.b = true;
      if (tag === 'I' || tag === 'EM') s.i = true;
      if (tag === 'U') s.u = true;
      if (tag === 'H2') {
        start('h');
        walk(n, { ...s, b: true });
        flush();
        return;
      }
      if (tag === 'UL' || tag === 'OL') {
        flush();
        let k = 0;
        n.childNodes.forEach((li) => {
          if (li.tagName !== 'LI') return;
          k += 1;
          start('li', { mark: tag === 'OL' ? `${k}.` : '\u2022' });
          walk(li, s);
          flush();
        });
        return;
      }
      if (tag === 'DIV' || tag === 'P') {
        start('p');
        walk(n, s);
        flush();
        return;
      }
      walk(n, s);
    });
  };
  walk(doc.body, {});
  flush();
  return blocks;
}
