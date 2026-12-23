/** The main page of the Scientific Calculator: screen, keys, memory, variables and history. */
import React, { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { VARS, evaluate, otherForms, show } from '../../lib/calc/engine';
import { box, erase, fromPlain, insert, jump, places, step, toEngine } from '../../lib/calc/natural';
import { playKey } from '../../lib/uiSounds';
import { Natural, Pretty } from './Natural';
import { attempt } from './parts';

// what a key types: plain text or a box with empty slots. [on the key, what it types], then the same for the 2nd key.
// A label that is a box is drawn small on the key itself.
const B = Object.fromEntries(['frac', 'mixed', 'pow', 'ten', 'sqrt', 'cbrt', 'root', 'abs', 'logb', 'integ', 'diff', 'sum', 'prod', 'nCr', 'nPr'].map((k) => [k, box(k)]));
const inv = (n) => <>{n}<sup>−1</sup></>;
const choose = (c) => <span className="sc-ncr"><sup>n</sup>{c}<sub>r</sub></span>; // n up, r down, as in a book
const FKEYS = [
  [[B.frac, B.frac, 'fraction'], [B.mixed, B.mixed, 'mixed fraction']],
  [[B.sqrt, B.sqrt, 'square root'], [B.cbrt, B.cbrt, 'cube root']],
  [[`x${box('pow', '2')}`, box('pow', '2'), 'squared'], [`x${box('pow', '3')}`, box('pow', '3'), 'cubed']],
  [[`x${B.pow}`, B.pow, 'power'], [B.root, B.root, 'any root']],
  [['log', 'log('], [`10${B.pow}`, `10${B.pow}`, '10 to the power']],
  [['ln', 'ln('], [`e${B.pow}`, `e${B.pow}`, 'e to the power']],
  [['sin', 'sin('], [inv('sin'), 'asin(', 'inverse sin']],
  [['cos', 'cos('], [inv('cos'), 'acos(', 'inverse cos']],
  [['tan', 'tan('], [inv('tan'), 'atan(', 'inverse tan']],
  [[`x${box('pow', '-1')}`, box('pow', '-1'), 'one over'], ['LCM', 'lcm(']],
  [['x!', '!'], ['mod', 'mod(']],
  [[<>log<sub>□</sub></>, B.logb, 'log with a base'], ['GCD', 'gcd(']],
  [['sinh', 'sinh('], [inv('sinh'), 'asinh(', 'inverse sinh']],
  [['cosh', 'cosh('], [inv('cosh'), 'acosh(', 'inverse cosh']],
  [['tanh', 'tanh('], [inv('tanh'), 'atanh(', 'inverse tanh']],
  [[choose('C'), B.nCr, 'combinations, n C r'], [choose('P'), B.nPr, 'permutations, n P r']],
  [[B.abs, B.abs, 'absolute value'], ['round', 'round(']],
  [['π', 'π'], ['∞', 'inf']],
  [['∫', B.integ, 'integral'], ['Π', B.prod, 'product']],
  [[box('frac', 'd', 'dx'), B.diff, 'derivative'], ['sec', 'sec(']],
  [['Σ', B.sum, 'sum of a series'], ['csc', 'csc(']],
  [['Solve', 'solve('], ['cot', 'cot(']],
  [['° ′ ″', 'DMS', 'degrees minutes seconds'], ['%', '%']],
  [['e', 'e'], ['i', 'i']],
];
const TOP = [['LEFT', '◀', 'cursor left'], ['RIGHT', '▶', 'cursor right'], ['S⇔D', 'S⇔D', 'fraction or decimal'], ['M+', 'M+'], ['(', '('], [')', ')'], [',', ',', 'comma']];
const TOP2 = { 'S⇔D': ['MC', 'MC', 'clear memory'], 'M+': ['M-', 'M−', 'memory minus'], ',': ['ran()', 'Rnd', 'random number'] };
const PAD = [
  '7', '8', '9', 'DEL', 'AC',
  '4', '5', '6', '×', '÷',
  '1', '2', '3', '+', '-',
  '0', '.', 'EXP', 'Ans', '=',
];
const PAD_NAME = { DEL: 'Delete', AC: 'Clear all', '×': 'times', '÷': 'divide', '-': 'minus', EXP: 'times ten to the power' };
// what goes between the commas, shown while such a function is being typed
const HELP = {
  'solve(': 'Solve(formula in x that equals 0, guess)',
  'mod(': 'mod(number, divide by)',
  'round(': 'round(number, decimal places)',
  'gcd(': 'GCD(a, b, ...)',
  'lcm(': 'LCM(a, b, ...)',
  'binom(': 'binom(n, p, k)',
  'poisson(': 'poisson(mean, k)',
};
const format = 'casio'; // how answers are written: like a real calculator
const isBox = (t) => typeof t === 'string' && /[\ue000-\ue0ff]/.test(t);
const Label = ({ t }) => (isBox(t) ? <Natural s={t} /> : t);

/** Shrinks a sum that is too big for the screen, then keeps the caret in sight. */
function useFit(ref, ...when) {
  useLayoutEffect(() => {
    const el = ref.current;
    const fit = () => {
      const inner = el.firstElementChild;
      inner.style.fontSize = '';
      const k = Math.min(el.clientHeight / inner.offsetHeight, Math.max(0.6, el.clientWidth / inner.scrollWidth));
      if (k < 1) inner.style.fontSize = `${Math.max(0.42, k * 0.98)}em`;
      const c = el.querySelector('.nm-caret')?.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      if (!c) el.scrollLeft = el.scrollWidth;
      else if (c.left < r.left + 12) el.scrollLeft -= r.left + 40 - c.left;
      else if (c.right > r.right - 4) el.scrollLeft += c.right - r.right + 24;
    };
    fit();
    const seen = new ResizeObserver(fit);
    seen.observe(el);
    return () => seen.disconnect();
  }, [ref, ...when]); // eslint-disable-line react-hooks/exhaustive-deps
}

export default function Keypad({ st, setSt, history, setHistory, expr, setExpr }) {
  const { vars, ans } = st;
  const angle = 'deg'; // degrees only, whatever an older visit saved
  const [at, setAt] = useState(expr.length); // the caret
  const [second, setSecond] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null); // the answer after "="
  const [view, setView] = useState(0); // which way of writing it
  const [storing, setStoring] = useState(false);
  const [past, setPast] = useState(false); // history over the keys (phone)
  const screen = useRef(null);
  const env = useMemo(() => ({ angle, vars: { ...vars, Ans: ans } }), [angle, vars, ans]);
  const work = (s) => attempt(() => evaluate(toEngine(s), env));
  useFit(screen, expr, at, done);

  // the answer while typing may come a moment later, so that fast typing never waits for it
  const later = useDeferredValue(expr);
  const live = useMemo(() => {
    if (!later.trim() || /ran/.test(later)) return null;
    return attempt(() => evaluate(toEngine(later), env)).value || null;
  }, [later, env]);
  const forms = useMemo(() => {
    if (!done) return [];
    const all = otherForms(done, angle);
    const exact = all.filter(([k]) => ['Fraction', 'Mixed', 'Exact'].includes(k));
    return [['Decimal', show(done, format)], ...exact, ...all.filter((x) => !exact.includes(x) && x[0] !== 'Decimal')];
  }, [done, angle]);
  const ways = forms.filter(([k], i) => i === 0 || ['Fraction', 'Mixed', 'Exact'].includes(k)).length;

  const change = (s, p) => {
    setExpr(s);
    setAt(p);
    setDone(null);
    setError('');
  };
  const type = (text) => {
    // after "=", an operator, a power or a fraction goes on from the answer and anything else starts afresh
    if (done) {
      const goesOn = /^[×÷+\-!%]/.test(text) || [B.frac[0], B.pow[0], B.ten[0]].includes(text[0]);
      change(...(goesOn ? insert('Ans', 3, text) : insert('', 0, text)));
      return;
    }
    // 5 then 10 to a power is 5×10 to it, not 510
    const joined = /^10[\ue000-\ue0ff]/.test(text) && /[\d.]/.test(expr[at - 1] || '') ? `×${text}` : text;
    const cut = joined.search(/[\ue000-\ue0ff]/);
    if (cut > 0) {
      const [s, p] = insert(expr, at, joined.slice(0, cut));
      change(...insert(s, p, joined.slice(cut)));
    } else change(...insert(expr, at, joined));
  };
  const move = (to) => {
    setAt(to);
    setDone(null);
    setError('');
  };
  const equals = () => {
    if (!expr.trim()) return;
    const { value: z, error: why } = work(expr);
    if (why) {
      setError(why);
      return;
    }
    const val = { re: z.re, im: z.im };
    setDone(val);
    setError('');
    // a sum with fractions or roots gets its answer as one, when there is one
    const kinds = otherForms(val, angle).map(([k]) => k);
    setView([B.frac, B.mixed, B.sqrt].some((b) => expr.includes(b[0])) && (kinds.includes('Fraction') || kinds.includes('Exact')) ? 1 : 0);
    setSt((s) => ({ ...s, ans: val, vars: z.store ? { ...s.vars, [z.store]: val } : s.vars }));
    setHistory((h) => [{ e: expr, z: val }, ...h.filter((x) => x.e !== expr)].slice(0, 40));
  };
  const memory = (sign) => {
    const now = done || work(expr).value;
    if (!now) return;
    setSt((s) => {
      const m = s.vars.M || { re: 0, im: 0 };
      return { ...s, vars: { ...s.vars, M: { re: m.re + sign * now.re, im: m.im + sign * now.im } } };
    });
  };
  const store = (name) => {
    if (!storing) {
      type(name);
      return;
    }
    const now = done || work(expr).value;
    if (now) setSt((s) => ({ ...s, vars: { ...s.vars, [name]: { re: now.re, im: now.im } } }));
    setStoring(false);
  };

  const press = (k) => {
    if (k === 'AC') change('', 0);
    else if (k === 'DEL') {
      if (done) move(expr.length);
      else change(...erase(expr, at));
    } else if (k === '=') equals();
    else if (k === 'LEFT') move(done ? expr.length : step(expr, at, -1));
    else if (k === 'RIGHT') move(done ? 0 : step(expr, at, 1));
    else if (k === 'S⇔D') setView((v) => (ways ? (v + 1) % ways : 0));
    else if (k === '2nd') setSecond((s) => !s);
    else if (k === 'STO') setStoring((s) => !s);
    else if (k === 'M+') memory(1);
    else if (k === 'M-') memory(-1);
    else if (k === 'MC') setSt((s) => ({ ...s, vars: { ...s.vars, M: { re: 0, im: 0 } } }));
    else if (k === 'EXP') type(B.ten);
    else if (k === 'DMS') {
      const before = expr.slice(0, at);
      type(/°\d+(\.\d+)?$/.test(before) ? '′' : /′\d+(\.\d+)?$/.test(before) ? '″' : '°');
    } else if (VARS.includes(k)) store(k);
    else type(k);
  };

  /* A key works the moment it is touched, not when the finger leaves: fast typing and two thumbs lose nothing. */
  const keyDown = (e) => {
    e.preventDefault();
    if (e.button) return;
    let key = e.target.closest('button');
    if (!key) {
      // between two keys: the nearest one was meant
      let best = 14;
      e.currentTarget.querySelectorAll('button').forEach((b) => {
        const r = b.getBoundingClientRect();
        const d = Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom));
        if (d < best) [best, key] = [d, b];
      });
    }
    if (!key) return;
    playKey(false, key.matches('.is-eq, .is-red'));
    flushSync(() => press(key.dataset.k)); // done before the next touch is read
  };
  // Enter on a key reached with Tab, or a screen reader; a finger or mouse was already served above
  const keyClick = (e) => {
    const key = e.target.closest('button');
    if (key && e.detail === 0) press(key.dataset.k);
  };

  // the keyboard of a computer
  const onKey = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || document.querySelector('.sc-side')) return;
    if (['Enter', ' '].includes(e.key) && e.target.closest?.('button')) return;
    const map = {
      Enter: '=', '*': '×', '/': B.frac, '^': B.pow, Backspace: 'DEL', Escape: 'AC', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT',
      '=': VARS.includes(expr.trim()) ? null : '=',
    };
    const plain = /^[\da-zA-Zπ.+\-(),!%=]$/.test(e.key);
    if (e.key === 'ArrowUp') move(jump(expr, at, -1));
    else if (e.key === 'ArrowDown') move(jump(expr, at, 1));
    else if (e.key === 'Home') move(0);
    else if (e.key === 'End') move(expr.length);
    else if (map[e.key]) press(map[e.key]);
    else if (plain && !VARS.includes(e.key)) type(e.key);
    else if (plain) store(e.key);
    else return;
    e.preventDefault();
    if (!e.repeat) playKey(false, e.key === 'Enter');
  };
  const onPaste = (e) => {
    const text = (e.clipboardData?.getData('text') || '').replace(/[^\d\sa-zA-Zπ√∛∞.+\-−–×÷*/^(),!%=°′″²³⁻¹]/g, '').replace(/[−–]/g, '-').replace(/\s+/g, '').slice(0, 300);
    if (!text || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    const s = done ? '' : expr;
    const p = done ? 0 : at;
    const piece = fromPlain(text);
    change(s.slice(0, p) + piece + s.slice(p), p + piece.length);
  };
  const latest = useRef({});
  useLayoutEffect(() => {
    latest.current = { onKey, onPaste };
  });
  useEffect(() => {
    const key = (e) => flushSync(() => latest.current.onKey(e));
    const paste = (e) => flushSync(() => latest.current.onPaste(e));
    window.addEventListener('keydown', key);
    window.addEventListener('paste', paste);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('paste', paste);
    };
  }, []);

  /** A tap on the sum puts the caret there. */
  const tap = (e) => {
    let [best, to] = [Infinity, expr.length];
    screen.current.querySelectorAll('[data-a]').forEach((el) => {
      const r = el.getBoundingClientRect();
      const d = Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom));
      if (d < best) [best, to] = [d, Number(e.clientX < (r.left + r.right) / 2 ? el.dataset.a : el.dataset.b)];
    });
    if (places(expr).includes(to)) move(to);
  };

  const now = done || live;
  const open = Object.keys(HELP).filter((f) => expr.includes(f)).sort((a, b) => expr.lastIndexOf(b) - expr.lastIndexOf(a))[0];
  const spoken = useMemo(() => attempt(() => toEngine(expr, true)).value || '', [expr]);

  return (
    <div className={`sc-calc ${past ? 'is-past' : ''}`}>
      <div className="sc-main">
        <div className="sc-screen">
          <div className="sc-lcd">
            <button type="button" className="sc-clock" aria-label="History" aria-pressed={past} onClick={() => setPast((p) => !p)}><ion-icon name="time-outline"></ion-icon></button>
            <div ref={screen} className="sc-sum" role="textbox" aria-readonly="true" tabIndex={0} aria-label={`Sum ${spoken}`} onClick={tap}>
              <div>{expr ? <Natural s={expr} at={done ? -1 : at} /> : <span className="nm sc-zero"><i className="nm-caret" />0</span>}</div>
            </div>
            <div className={`sc-answer ${done ? 'is-done' : ''}`} aria-live="polite">
              {error ? <span className="sc-error">{error}</span> : done ? <>= <Pretty text={forms[view]?.[1]} /></> : now ? <>= <Pretty text={show(now, format)} /></> : ' '}
            </div>
            {done ? (
              <div className="sc-forms">
                {forms.filter((_, i) => i !== view).map(([k, v]) => <span key={k}><small>{k}</small><Pretty text={v} flat /></span>)}
              </div>
            ) : (
              <p className="sc-hint">{open ? HELP[open] : ''}</p>
            )}
          </div>
        </div>

        <div className="sc-keys" data-no-sound onPointerDown={keyDown} onPointerUp={() => playKey(true)} onClick={keyClick} onContextMenu={(e) => e.preventDefault()}>
          <div className="sc-mem">
            <button type="button" data-k="2nd" className={second ? 'is-on' : ''} aria-pressed={second}>2nd</button>
            {TOP.map((key) => {
              const [k, label, name] = (second && TOP2[key[0]]) || key;
              return <button key={key[0]} type="button" data-k={k} aria-label={name}>{label}</button>;
            })}
          </div>
          <div className="sc-vars">
            <button type="button" data-k="STO" className={storing ? 'is-on' : ''} aria-pressed={storing}>{storing ? 'Into…' : 'Store'}</button>
            {VARS.map((v) => (
              <button key={v} type="button" data-k={v}>
                {v}
                {vars[v] && (vars[v].re || vars[v].im) ? <small>{show(vars[v], format)}</small> : null}
              </button>
            ))}
          </div>
          <div className="sc-fn">
            {FKEYS.map((key, i) => {
              const [label, text, name] = key[second ? 1 : 0];
              return <button key={i} type="button" data-k={text} aria-label={name}><Label t={label} /></button>;
            })}
          </div>
          <div className="sc-pad">
            {PAD.map((k) => (
              <button key={k} type="button" data-k={k} className={k === '=' ? 'is-eq' : k === 'AC' || k === 'DEL' ? 'is-red' : /[\d.]/.test(k) ? '' : 'is-op'} aria-label={PAD_NAME[k]}>
                {k === 'DEL' ? <ion-icon name="backspace-outline"></ion-icon> : k === 'EXP' ? <>×10<sup>x</sup></> : k === '-' ? '−' : k}
              </button>
            ))}
          </div>
        </div>
      </div>

      <aside className="sc-history">
        <div className="sc-history-head">
          <b>History</b>
          {history.length > 0 && <button type="button" onClick={() => setHistory([])}>Clear</button>}
        </div>
        {history.length === 0 && <p className="tl-help">Your sums are kept here on this device. Tap one to use it again.</p>}
        <ul>
          {history.map((h) => {
            const s = fromPlain(h.e); // sums saved before the book-style screen
            return (
              <li key={h.e}>
                <button type="button" onClick={() => { change(s, s.length); setPast(false); }}>
                  <span><Natural s={s} /></span>
                  <b><Pretty text={show(h.z, format)} /></b>
                </button>
              </li>
            );
          })}
        </ul>
      </aside>
    </div>
  );
}
