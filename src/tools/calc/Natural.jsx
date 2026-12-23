/** Draws a sum the way it is written in a book. What the pieces are is worked out in src/lib/calc/natural.js. */
import React, { useMemo } from 'react';
import { read } from '../../lib/calc/natural';

const SMALL = 0.65; // powers, limits
const FRAC = 0.86;
const INVERSE = { asinh: 'sinh', acosh: 'cosh', atanh: 'tanh', asin: 'sin', acos: 'cos', atan: 'tan' };
const NICE = { '-': '−', gcd: 'GCD', lcm: 'LCM', sqrt: '√', cbrt: '∛', ran: 'Rand', inf: '∞', pi: 'π', solve: 'Solve' };

/* How far a row reaches above and below its middle line, in em: brackets and powers grow with what they stand by. */
const tall = (row) => {
  const all = row.items.map((it, i) => size(it, row.items, i));
  return all.reduce((m, x) => ({ a: Math.max(m.a, x.a), b: Math.max(m.b, x.b) }), { a: 0.6, b: 0.6 });
};
function size(it, items, i) {
  if (it.t === 'ch') return { a: 0.6, b: 0.6 };
  const [p, q, r] = it.slots.map(tall);
  const h = (x) => x.a + x.b;
  switch (it.kind) {
    case 'frac':
      return { a: FRAC * h(p) + 0.05, b: FRAC * h(q) + 0.05 };
    case 'mixed':
      return { a: Math.max(p.a, FRAC * h(q) + 0.05), b: Math.max(p.b, FRAC * h(r) + 0.05) };
    case 'pow':
      return { a: base(items, i) - 0.55 + SMALL * h(p), b: 0.6 };
    case 'ten':
      return { a: 0.05 + SMALL * h(p), b: 0.6 };
    case 'sqrt':
    case 'cbrt':
      return { a: p.a + 0.12, b: p.b };
    case 'root':
      return { a: q.a + 0.12, b: q.b };
    case 'logb':
      return { a: q.a, b: Math.max(q.b, 0.9) };
    case 'integ':
    case 'sum':
    case 'prod':
      return { a: Math.max(1.35, p.a), b: Math.max(1.35, p.b) };
    case 'diff':
      return { a: Math.max(1.05, p.a), b: Math.max(1.05, p.b) };
    default:
      return p;
  }
}
/** The matching "(" of the ")" at i, or -1. */
function mate(items, i) {
  for (let k = i, depth = 0; k >= 0; k -= 1) {
    const t = items[k].text || '';
    depth += t === ')' ? 1 : t.endsWith('(') ? -1 : 0;
    if (depth === 0) return k;
  }
  return -1;
}
/** How high the thing under a power reaches. */
function base(items, i) {
  const b = items[i - 1];
  if (!b) return 0.6;
  if (b.text === ')') {
    const from = mate(items, i - 1);
    return from < 0 ? 0.6 : tall({ items: items.slice(from + 1, i - 1) }).a;
  }
  return size(b, items, i - 1).a;
}

const Bracket = ({ ch, h }) => <span className="nm-br" style={h > 1.3 ? { transform: `scale(${Math.min(1.5, 1 + h / 9)}, ${h / 1.2})`, margin: '0 .1em' } : undefined}>{ch}</span>;
const Caret = () => <i className="nm-caret" />;
const Roof = ({ children }) => (
  <span className="nm-root">
    <svg viewBox="0 0 10 20" preserveAspectRatio="none" aria-hidden="true"><path d="M.5 12.5 3 11l3 8L9.6.6" /></svg>
    <span>{children}</span>
  </span>
);

const Slot = ({ a, at }) => <span className="nm-slot" data-a={a} data-b={a}>{at === a && <Caret />}</span>;
/** sin( and the like with nothing in them yet: an empty box shows where the number goes. */
const opens = (it, next) => /\w\($/.test(it?.text || '') && (!next || next.text === ')');

function Row({ row, at, slot }) {
  const { items } = row;
  if (!items.length && slot) return <Slot a={row.a} at={at} />;
  return (
    <span className="nm-row">
      {items.map((it, i) => (
        <React.Fragment key={it.a}>
          {at === it.a && !opens(items[i - 1], it) && <Caret />}
          {it.t === 'ch' ? <Piece it={it} items={items} i={i} /> : <Box it={it} items={items} i={i} at={at} />}
          {opens(it, items[i + 1]) && <Slot a={it.b} at={at} />}
        </React.Fragment>
      ))}
      {at === row.b && !opens(items.at(-1)) && <Caret />}
    </span>
  );
}

function Piece({ it, items, i }) {
  const place = { 'data-a': it.a, 'data-b': it.b };
  const name = it.text.endsWith('(') ? it.text.slice(0, -1) : it.text;
  if (it.text.endsWith('(') || it.text === ')') {
    let [from, to] = [i + 1, items.length];
    if (it.text === ')') [from, to] = [Math.max(0, mate(items, i) + 1), i];
    else for (let k = i + 1; k < items.length; k += 1) if (items[k].text === ')' && mate(items, k) === i) to = k;
    const m = tall({ items: items.slice(from, to) });
    const inv = INVERSE[name];
    return (
      <span {...place}>
        {it.text !== ')' && name && <span className="nm-fn">{inv || NICE[name] || name}{inv && <sup>−1</sup>}</span>}
        <Bracket ch={it.text === ')' ? ')' : '('} h={2 * Math.max(m.a, m.b)} />
      </span>
    );
  }
  const op = '+-×÷='.includes(it.text) && i > 0 && !/^[+\-×÷=(,]$|\($/.test(items[i - 1].text || '');
  return <span {...place} className={op ? 'nm-op' : /^[xyei]$/.test(it.text) ? 'nm-var' : undefined}>{NICE[it.text] || it.text}</span>;
}

function Box({ it, items, i, at }) {
  const s = it.slots.map((x) => <Row key={x.a} row={x} at={at} slot />);
  const up = (h) => ({ verticalAlign: `${(h / SMALL).toFixed(3)}em` });
  // what stands under a big sign goes in brackets when it is more than one piece
  const body = (k) => {
    const m = tall(it.slots[k]);
    const h = 2 * Math.max(m.a, m.b);
    return <><Bracket ch="(" h={h} />{s[k]}<Bracket ch=")" h={h} /></>;
  };
  const frac = (a, b) => <span className="nm-frac"><span>{a}</span><span>{b}</span></span>;
  switch (it.kind) {
    case 'frac':
      return frac(s[0], s[1]);
    case 'hole':
      return s[0];
    case 'mixed':
      return <>{s[0]}{frac(s[1], s[2])}</>;
    case 'pow':
      return <span className="nm-small" style={up(base(items, i) - 0.42 + SMALL * tall(it.slots[0]).b * 0.72)}>{s[0]}</span>;
    case 'ten':
      return <><span data-a={it.a} data-b={it.slots[0].a}>×10</span><span className="nm-small" style={up(0.18 + SMALL * tall(it.slots[0]).b * 0.72)}>{s[0]}</span></>;
    case 'sqrt':
      return <Roof>{s[0]}</Roof>;
    case 'cbrt':
      return <><span className="nm-index">3</span><Roof>{s[0]}</Roof></>;
    case 'root':
      return <><span className="nm-index">{s[0]}</span><Roof>{s[1]}</Roof></>;
    case 'abs':
      return <span className="nm-abs">{s[0]}</span>;
    case 'logb':
      return <><span className="nm-fn">log</span><span className="nm-small" style={up(-0.22)}>{s[0]}</span>{body(1)}</>;
    case 'integ':
      return <><span className="nm-int">∫</span><span className="nm-limits"><span>{s[2]}</span><span>{s[1]}</span></span>{s[0]}<span className="nm-dx">d<span className="nm-var">x</span></span></>;
    case 'sum':
    case 'prod':
      return <><span className="nm-big"><span>{s[2]}</span><b>{it.kind === 'sum' ? 'Σ' : 'Π'}</b><span><span className="nm-var">x</span>={s[1]}</span></span>{body(0)}</>;
    case 'diff':
      return <>{frac('d', <>d<span className="nm-var">x</span></>)}{body(0)}<span className="nm-at"><span className="nm-var">x</span>={s[1]}</span></>;
    default: // nCr, nPr
      return <><span className="nm-small" style={up(0.46)}>{s[0]}</span><span className="nm-choose">{it.kind[1]}</span><span className="nm-small" style={up(-0.26)}>{s[1]}</span></>;
  }
}

/** at: where the caret is, or nothing for a sum that is only shown. */
export const Natural = React.memo(function Natural({ s, at = -1 }) {
  const row = useMemo(() => read(s), [s]);
  return <span className="nm"><Row row={row} at={at} /></span>;
});

const RAISED = { '⁻': '−', '⁰': 0, '¹': 1, '²': 2, '³': 3, '⁴': 4, '⁵': 5, '⁶': 6, '⁷': 7, '⁸': 8, '⁹': 9 };
/** An answer: 5×10⁻³, 4√3 and 1/2 with a real power, root and fraction. flat leaves 1/2 on one line. */
export function Pretty({ text, flat }) {
  if (typeof text !== 'string') return text ?? null;
  return (
    <span className="nm">
      {text.split(/((?:\d*√\d+|\d*π|\d+)\/\d+(?![\d./])|√\d+|[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)/).map((part, i) => {
        if (i % 2 === 0) return part;
        const [top, bottom] = part.split('/');
        if (bottom && !flat) return <span key={i} className="nm-frac"><span><Pretty text={top} /></span><span>{bottom}</span></span>;
        if (bottom) return <React.Fragment key={i}><Pretty text={top} />/{bottom}</React.Fragment>;
        if (part[0] === '√') return <Roof key={i}>{part.slice(1)}</Roof>;
        return <sup key={i}>{[...part].map((d) => RAISED[d]).join('')}</sup>;
      })}
    </span>
  );
}
