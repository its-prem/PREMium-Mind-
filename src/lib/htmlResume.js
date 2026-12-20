/**
 * Resume designs written in HTML + CSS in the admin panel. Their id starts with "html-".
 *
 * The design holds placeholders:
 *   {{name}} {{title}} {{email}} {{phone}} {{location}} {{link}} {{summary}} {{accent}}
 *   {{#skills}} {{.}} {{/skills}}
 *   {{#experience}} {{role}} {{company}} {{period}} {{#points}} {{.}} {{/points}} {{/experience}}
 *   {{#education}} {{degree}} {{school}} {{period}} {{score}} {{/education}}
 *   {{#projects}} {{name}} {{desc}} {{/projects}}
 *   {{#summary}} shown only when filled {{/summary}}      {{^experience}} shown only when empty {{/experience}}
 *
 * Everything the student types is escaped, and the page is drawn in a frame where no script can run.
 */

export const isHtmlTemplate = (id) => /^html-[a-z0-9-]+$/i.test(String(id || ''));

const escapeHtml = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const TAG = /\{\{\s*([#^/]?)\s*([A-Za-z_][\w]*|\.)\s*\}\}/g;

function parse(source) {
  const root = { children: [] };
  const stack = [root];
  let last = 0;
  String(source || '').replace(TAG, (match, mark, key, at) => {
    const top = stack[stack.length - 1];
    top.children.push(source.slice(last, at));
    last = at + match.length;
    if (mark === '#' || mark === '^') {
      const node = { key, inverted: mark === '^', children: [] };
      top.children.push(node);
      stack.push(node);
    } else if (mark === '/') {
      if (stack.length > 1 && top.key === key) stack.pop();
    } else {
      top.children.push({ key });
    }
    return match;
  });
  stack[stack.length - 1].children.push(String(source || '').slice(last));
  return root.children;
}

function lookup(scopes, key) {
  if (key === '.') return scopes[scopes.length - 1];
  for (let i = scopes.length - 1; i >= 0; i -= 1) {
    const s = scopes[i];
    if (s && typeof s === 'object' && Object.prototype.hasOwnProperty.call(s, key)) return s[key];
  }
  return '';
}

function draw(nodes, scopes) {
  return nodes
    .map((node) => {
      if (typeof node === 'string') return node;
      const value = lookup(scopes, node.key);
      if (!node.children) return Array.isArray(value) || typeof value === 'object' ? '' : escapeHtml(value);
      const empty = Array.isArray(value) ? value.length === 0 : !value;
      if (node.inverted) return empty ? draw(node.children, scopes) : '';
      if (empty) return '';
      if (Array.isArray(value)) return value.map((item) => draw(node.children, [...scopes, item])).join('');
      return draw(node.children, scopes);
    })
    .join('');
}

/** The design filled with one student's details. */
export function renderTemplate(html, data, accent) {
  const experience = (data.experience || []).map((e) => ({
    ...e,
    points: String(e.points || '')
      .split('\n')
      .map((t) => t.trim())
      .filter(Boolean),
  }));
  return draw(parse(String(html || '')), [{ ...data, experience, accent }]);
}

/** A whole page for the frame. The policy inside it allows styles, fonts and pictures only. */
export function buildSrcdoc(html, data, accent) {
  const color = /^#[0-9a-f]{3,8}$/i.test(accent || '') ? accent : '#09090b';
  return (
    '<!doctype html><meta charset="utf-8">' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\' https://fonts.googleapis.com; font-src https://fonts.gstatic.com data:; img-src https: data:">' +
    `<style>:root{--accent:${color}}html,body{margin:0;width:794px;height:1123px;overflow:hidden;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}</style>` +
    renderTemplate(html, data, color)
  );
}

export const STARTER_TEMPLATE = `<style>
  body { font-family: Arial, sans-serif; color: #18181b; font-size: 13px; line-height: 1.5; }
  .page { padding: 48px 52px; }
  h1 { margin: 0; font-size: 30px; color: var(--accent); }
  h2 { margin: 22px 0 8px; font-size: 13px; text-transform: uppercase; border-bottom: 2px solid var(--accent); }
  p, ul { margin: 0; }
  .row { display: flex; justify-content: space-between; gap: 12px; }
  .contact span { margin-right: 14px; }
</style>
<div class="page">
  <h1>{{name}}</h1>
  <p>{{title}}</p>
  <p class="contact"><span>{{email}}</span><span>{{phone}}</span><span>{{location}}</span><span>{{link}}</span></p>

  {{#summary}}<h2>Summary</h2><p>{{summary}}</p>{{/summary}}

  {{#experience}}
    <div class="row"><b>{{role}} - {{company}}</b><span>{{period}}</span></div>
    <ul>{{#points}}<li>{{.}}</li>{{/points}}</ul>
  {{/experience}}

  <h2>Education</h2>
  {{#education}}<div class="row"><span><b>{{degree}}</b>, {{school}} ({{score}})</span><span>{{period}}</span></div>{{/education}}

  <h2>Projects</h2>
  {{#projects}}<p><b>{{name}}</b>: {{desc}}</p>{{/projects}}

  <h2>Skills</h2>
  <p>{{#skills}}<span>{{.}} | </span>{{/skills}}</p>
</div>
`;
