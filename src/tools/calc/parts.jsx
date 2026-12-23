/** Small pieces shared by the pages of the Scientific Calculator. */
import React, { useState } from 'react';
import { evaluate, fmt, show, toFraction } from '../../lib/calc/engine';
import { Pretty } from './Natural';

/** Work out something that may complain: gives { value } or { error }. */
export function attempt(f) {
  try {
    return { value: f() };
  } catch (e) {
    return { error: e.name === 'Error' || e.constructor?.name === 'CalcError' ? e.message : 'Check what you typed' };
  }
}

/** A box may hold a sum too: 1/2, √2, 2π. Empty counts as 0. */
export function num(text, env) {
  if (!String(text).trim()) return 0;
  const z = evaluate(String(text), env);
  if (z.im) throw new Error('Only real numbers here');
  return z.re;
}

/** 0.5 -> 1/2 when the fraction is short, so matrix and equation answers read as in the book. */
export function nice(x) {
  const f = Number.isInteger(x) ? null : toFraction(x, 999);
  return f ? `${f[0]}/${f[1]}` : fmt(x);
}

export function Num({ value, onChange, label, wide, hint = '0' }) {
  return (
    <input
      className={`tl-input sc-num ${wide ? 'is-wide' : ''}`}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={hint}
      aria-label={label}
      autoComplete="off"
      autoCapitalize="off"
      spellCheck={false}
    />
  );
}

export function Rows({ rows }) {
  return (
    <dl className="sc-rows">
      {rows.filter((x) => x && x[1] != null && x[1] !== '').map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd><Pretty text={v} /></dd>
        </div>
      ))}
    </dl>
  );
}

export function Grid({ m }) {
  return (
    <div className="sc-matrix" style={{ '--cols': m[0].length }}>
      {m.flatMap((row, i) => row.map((v, j) => <span key={`${i}-${j}`}><Pretty text={nice(v)} /></span>))}
    </div>
  );
}

export const Oops = ({ children }) => (children ? <p className="sc-error" role="alert">{children}</p> : null);

export function Seg({ items, value, onChange, label }) {
  return (
    <div className="sc-seg" role="group" aria-label={label}>
      {items.map(([id, text]) => (
        <button key={id} type="button" className={id === value ? 'is-on' : ''} aria-pressed={id === value} onClick={() => onChange(id)}>
          {text}
        </button>
      ))}
    </div>
  );
}

/** State that stays on this device. */
export function useSaved(key, first) {
  const [v, setV] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? first;
    } catch {
      return first;
    }
  });
  const save = (next) =>
    setV((old) => {
      const val = typeof next === 'function' ? next(old) : next;
      try {
        localStorage.setItem(key, JSON.stringify(val));
      } catch {
        /* storage blocked */
      }
      return val;
    });
  return [v, save];
}

export const showRoot = (z) => (z.im ? show(z) : nice(z.re) === fmt(z.re) ? fmt(z.re) : `${nice(z.re)}  =  ${fmt(z.re)}`);
