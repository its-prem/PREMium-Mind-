/** The main page of the Scientific Calculator: screen, keys, memory, variables and history. */
import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { VARS, evaluate, otherForms, show } from '../../lib/calc/engine';
import { Seg, attempt } from './parts';

// [on the key, what it types] and the same for the 2nd key
const FKEYS = [
  [['sin', 'sin('], ['sin⁻¹', 'asin(']],
  [['cos', 'cos('], ['cos⁻¹', 'acos(']],
  [['tan', 'tan('], ['tan⁻¹', 'atan(']],
  [['log', 'log('], ['10^x', '10^(']],
  [['ln', 'ln('], ['e^x', 'e^(']],
  [['log_a', 'logb('], ['GCD', 'gcd(']],
  [['sinh', 'sinh('], ['sinh⁻¹', 'asinh(']],
  [['cosh', 'cosh('], ['cosh⁻¹', 'acosh(']],
  [['tanh', 'tanh('], ['tanh⁻¹', 'atanh(']],
  [['√', '√('], ['∛', '∛(']],
  [['x²', '^2'], ['x³', '^3']],
  [['x^y', '^('], ['^y√x', 'root(']],
  [['x⁻¹', '^(-1)'], ['LCM', 'lcm(']],
  [['x!', '!'], ['mod', 'mod(']],
  [['nCr', 'nCr('], ['nPr', 'nPr(']],
  [['|x|', 'abs('], ['round', 'round(']],
  [['π', 'π'], ['∞', 'inf']],
  [['e', 'e'], ['i', 'i']],
  [['∫', 'integ('], ['Π', 'prod(']],
  [['d/dx', 'diff('], ['sec', 'sec(']],
  [['Σ', 'sum('], ['csc', 'csc(']],
  [['Solve', 'solve('], ['cot', 'cot(']],
  [['° ′ ″', 'DMS'], ['%', '%']],
  [['x', 'x'], ['Rand', 'ran()']],
];
const PAD = [
  '7', '8', '9', 'DEL', 'AC',
  '4', '5', '6', '×', '÷',
  '1', '2', '3', '+', '-',
  '0', '.', 'EXP', 'Ans', '=',
];
// what goes between the commas, shown while such a function is being typed
const HELP = {
  'integ(': '∫  integ(formula in x, from, to)',
  'diff(': 'd/dx  diff(formula in x, at x)   for the 2nd derivative: diff(formula, x, 2)',
  'sum(': 'Σ  sum(formula in x, from, to)',
  'prod(': 'Π  prod(formula in x, from, to)',
  'solve(': 'solve(formula in x that equals 0, guess)',
  'logb(': 'logb(base, number)',
  'root(': 'root(which root, number)',
  'nCr(': 'nCr(n, r)',
  'nPr(': 'nPr(n, r)',
  'mod(': 'mod(number, divide by)',
  'round(': 'round(number, decimal places)',
  'gcd(': 'gcd(a, b, ...)',
  'lcm(': 'lcm(a, b, ...)',
  'binom(': 'binom(n, p, k)',
  'poisson(': 'poisson(mean, k)',
};
const FORMATS = [['norm', 'Normal'], ['sci', 'Scientific'], ['eng', 'Engineering'], ...[0, 1, 2, 3, 4, 6, 8].map((n) => [`fix${n}`, `${n} decimals`])];
/** x^y and log_a with a real raised or lowered letter: the font has no small ones. */
function Label({ t }) {
  const [, a, mark, small, b] = /^([^^_]*)(?:([\^_])(.))?(.*)$/.exec(t);
  return <span>{a}{mark && (mark === '^' ? <sup>{small}</sup> : <sub>{small}</sub>)}{b}</span>;
}
const isTouch = () => window.matchMedia?.('(pointer: coarse)').matches;

export default function Keypad({ st, setSt, history, setHistory, expr, setExpr }) {
  const { angle, format, vars, ans } = st;
  const [second, setSecond] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null); // the answer after "="
  const [storing, setStoring] = useState(false);
  const [past, setPast] = useState(false); // history over the keys (phone)
  const box = useRef(null);
  const caret = useRef(null);
  const env = useMemo(() => ({ angle, vars: { ...vars, Ans: ans } }), [angle, vars, ans]);

  useLayoutEffect(() => {
    if (caret.current == null || !box.current) return;
    box.current.setSelectionRange(caret.current, caret.current);
    box.current.scrollLeft = caret.current >= expr.length ? box.current.scrollWidth : box.current.scrollLeft;
    caret.current = null;
  }, [expr]);

  const live = useMemo(() => {
    if (!expr.trim() || /ran/.test(expr)) return null;
    return attempt(() => evaluate(expr, env)).value || null;
  }, [expr, env]);

  const change = (text, at) => {
    caret.current = at;
    setExpr(text);
    setDone(null);
    setError('');
  };
  const type = (text) => {
    // after "=", an operator goes on from the answer and anything else starts afresh
    if (done) {
      const next = /^[\^×÷+\-!%]/.test(text) ? `Ans${text}` : text;
      change(next, next.length);
      return;
    }
    const el = box.current;
    const a = el?.selectionStart ?? expr.length;
    const b = el?.selectionEnd ?? expr.length;
    change(expr.slice(0, a) + text + expr.slice(b), a + text.length);
  };
  const erase = () => {
    if (done) {
      setDone(null);
      return;
    }
    const a = box.current?.selectionStart ?? expr.length;
    const b = box.current?.selectionEnd ?? expr.length;
    if (a !== b) return change(expr.slice(0, a) + expr.slice(b), a);
    if (!a) return undefined;
    const word = /(?:[a-zA-Z]+\(|Ans|inf|[√∛]\(|.)$/u.exec(expr.slice(0, a))[0]; // "sin(" goes in one tap
    return change(expr.slice(0, a - word.length) + expr.slice(a), a - word.length);
  };
  const equals = () => {
    if (!expr.trim()) return;
    const { value: z, error: why } = attempt(() => evaluate(expr, env));
    if (why) {
      setError(why);
      return;
    }
    const val = { re: z.re, im: z.im };
    setDone(val);
    setError('');
    setSt((s) => ({ ...s, ans: val, vars: z.store ? { ...s.vars, [z.store]: val } : s.vars }));
    setHistory((h) => [{ e: expr, z: val, a: angle }, ...h.filter((x) => x.e !== expr)].slice(0, 40));
  };
  const press = (k) => {
    if (k === 'AC') change('', 0);
    else if (k === 'DEL') erase();
    else if (k === '=') equals();
    else if (k === 'EXP') type('E');
    else if (k === 'DMS') {
      const before = expr.slice(0, box.current?.selectionStart ?? expr.length);
      type(/°\d+(\.\d+)?$/.test(before) ? '′' : /′\d+(\.\d+)?$/.test(before) ? '″' : '°');
    } else type(k);
  };

  const now = done || live;
  const memory = (sign) => {
    if (!now) return;
    const m = vars.M || { re: 0, im: 0 };
    setSt((s) => ({ ...s, vars: { ...s.vars, M: { re: m.re + sign * now.re, im: m.im + sign * now.im } } }));
  };
  const store = (name) => {
    if (storing) {
      if (now) setSt((s) => ({ ...s, vars: { ...s.vars, [name]: { re: now.re, im: now.im } } }));
      setStoring(false);
    } else type(name);
  };
  const open = Object.keys(HELP).filter((f) => expr.includes(f)).sort((a, b) => expr.lastIndexOf(b) - expr.lastIndexOf(a))[0];
  const keep = (e) => e.preventDefault(); // tapping a key must not take the cursor out of the sum

  return (
    <div className={`sc-calc ${past ? 'is-past' : ''}`}>
      <div className="sc-main">
        <div className="sc-screen">
          <div className="sc-screen-top">
            <Seg label="Angle unit" items={[['deg', 'DEG'], ['rad', 'RAD'], ['grad', 'GRAD']]} value={angle} onChange={(v) => setSt((s) => ({ ...s, angle: v }))} />
            <button type="button" className="sc-clock" aria-label="History" aria-pressed={past} onClick={() => setPast((p) => !p)}><ion-icon name="time-outline"></ion-icon></button>
            <select className="sc-format" aria-label="How answers are written" value={format} onChange={(e) => setSt((s) => ({ ...s, format: e.target.value }))}>
              {FORMATS.map(([id, t]) => <option key={id} value={id}>{t}</option>)}
            </select>
          </div>
          <input
            ref={box}
            className="sc-input"
            value={expr}
            placeholder="0"
            aria-label="Sum"
            inputMode={isTouch() ? 'none' : 'text'}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            onChange={(e) => change(e.target.value.replace(/\*/g, '×').replace(/\//g, '÷'), e.target.selectionStart)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || (e.key === '=' && !VARS.includes(expr.trim()))) {
                e.preventDefault();
                equals();
              } else if (e.key === 'Escape') press('AC');
            }}
          />
          <div className={`sc-answer ${done ? 'is-done' : ''}`} aria-live="polite">
            {error ? <span className="sc-error">{error}</span> : now ? `= ${show(now, format)}` : ' '}
          </div>
          {done ? (
            <div className="sc-forms">
              {otherForms(done, angle).map(([k, v]) => <span key={k}><small>{k}</small>{v}</span>)}
            </div>
          ) : (
            <p className="sc-hint">{open ? HELP[open] : ''}</p>
          )}
        </div>

        <div className="sc-keys" onPointerDown={keep}>
        <div className="sc-mem">
          <button type="button" className={second ? 'is-on' : ''} aria-pressed={second} onClick={() => setSecond((s) => !s)}>2nd</button>
          <button type="button" onClick={() => setSt((s) => ({ ...s, vars: { ...s.vars, M: { re: 0, im: 0 } } }))}>MC</button>
          <button type="button" onClick={() => type('M')}>MR</button>
          <button type="button" onClick={() => memory(1)}>M+</button>
          <button type="button" onClick={() => memory(-1)}>M−</button>
          <button type="button" onClick={() => type('(')}>(</button>
          <button type="button" onClick={() => type(')')}>)</button>
          <button type="button" aria-label="comma" onClick={() => type(',')}>,</button>
        </div>
        <div className="sc-fn">
          {FKEYS.map((k) => {
            const [label, text] = k[second ? 1 : 0];
            return <button key={k[0][0]} type="button" onClick={() => press(text)}><Label t={label} /></button>;
          })}
        </div>
        <div className="sc-pad">
          {PAD.map((k) => (
            <button key={k} type="button" className={k === '=' ? 'is-eq' : k === 'AC' || k === 'DEL' ? 'is-red' : /[\d.]/.test(k) ? '' : 'is-op'} aria-label={{ DEL: 'Delete', AC: 'Clear all', '×': 'times', '÷': 'divide', '-': 'minus', EXP: 'times ten to the power' }[k]} onClick={() => press(k)}>
              {k === 'DEL' ? <ion-icon name="backspace-outline"></ion-icon> : k === 'EXP' ? <Label t="×10^x" /> : k === '-' ? '−' : k}
            </button>
          ))}
        </div>
        <div className="sc-vars">
          <button type="button" className={storing ? 'is-on' : ''} aria-pressed={storing} onClick={() => setStoring((s) => !s)}>{storing ? 'Store in…' : 'Store'}</button>
          {VARS.map((v) => (
            <button key={v} type="button" onClick={() => store(v)}>
              {v}
              <small>{vars[v] ? show(vars[v]) : '–'}</small>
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
          {history.map((h) => (
            <li key={h.e}>
              <button type="button" onClick={() => { change(h.e, h.e.length); setPast(false); }}>
                <span>{h.e} <small>{h.a !== 'deg' ? h.a.toUpperCase() : ''}</small></span>
                <b>{show(h.z, format)}</b>
              </button>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
