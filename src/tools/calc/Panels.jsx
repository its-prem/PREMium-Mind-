/** The advanced pages of the Scientific Calculator: each one is a small component of its own. */
import React, { useMemo, useState } from 'react';
import { compile, derivative, evaluate, exactForm, fmt, integrate, show, solveNear } from '../../lib/calc/engine';
import { BASES, CONSTANTS, UNITS, convert, group, inBits, linearSolve, mat, numbers, polyRoots, readBase, regression, stats, vectors } from '../../lib/calc/more';
import { Grid, Num, Oops, Rows, Seg, attempt, nice, num, showRoot } from './parts';

const put = (list, i, v) => list.map((x, k) => (k === i ? v : x));
const LETTERS = ['x', 'y', 'z', 'w'];

export function Equations() {
  const [kind, setKind] = useState('p2');
  const n = Number(kind[1]);
  const poly = kind[0] === 'p';
  const [co, setCo] = useState(Array(5).fill(''));
  const [rows, setRows] = useState(Array.from({ length: 4 }, () => Array(5).fill('')));
  const out = attempt(() => {
    if (poly) {
      const list = co.slice(0, n + 1);
      return list[0].trim() && list.some((v, i) => i && v.trim()) ? polyRoots(list.map((v) => num(v))) : null;
    }
    const part = rows.slice(0, n).map((r) => [...r.slice(0, n), r[4]]);
    return part.every((r) => r.some((v) => v.trim())) ? linearSolve(part.map((r) => r.map((v) => num(v)))) : null;
  });
  return (
    <>
      <Seg label="Kind of equation" items={[['p2', 'Quadratic'], ['p3', 'Cubic'], ['p4', 'Power 4'], ['l2', '2 unknowns'], ['l3', '3 unknowns'], ['l4', '4 unknowns']]} value={kind} onChange={setKind} />
      {poly ? (
        <div className="sc-eq">
          {co.slice(0, n + 1).map((v, i) => (
            <span key={i}>
              <Num value={v} onChange={(t) => setCo(put(co, i, t))} label={`Number with x to the power ${n - i}`} />
              {n - i > 0 && <b>x{n - i > 1 && <sup>{n - i}</sup>}</b>}
              <i>{i < n ? '+' : '= 0'}</i>
            </span>
          ))}
        </div>
      ) : (
        rows.slice(0, n).map((r, i) => (
          <div className="sc-eq" key={i}>
            {LETTERS.slice(0, n).map((l, j) => (
              <span key={l}>
                <Num value={r[j]} onChange={(t) => setRows(put(rows, i, put(r, j, t)))} label={`Equation ${i + 1}, number with ${l}`} />
                <b>{l}</b>
                <i>{j < n - 1 ? '+' : '='}</i>
              </span>
            ))}
            <span><Num value={r[4]} onChange={(t) => setRows(put(rows, i, put(r, 4, t)))} label={`Equation ${i + 1}, right side`} /></span>
          </div>
        ))
      )}
      <Oops>{out.error}</Oops>
      {out.value && <Rows rows={out.value.map((z, i) => (poly ? [`x${'₁₂₃₄'[i]}`, showRoot(z)] : [LETTERS[i], showRoot({ re: z, im: 0 })]))} />}
    </>
  );
}

const MAT_OPS = [
  ['A + B', (a, b) => mat.add(a, b)], ['A − B', (a, b) => mat.sub(a, b)], ['A × B', (a, b) => mat.mul(a, b)], ['B × A', (a, b) => mat.mul(b, a)],
  ['det A', (a) => mat.det(a)], ['A⁻¹', (a) => mat.inverse(a)], ['Aᵀ', (a) => mat.transpose(a)], ['A²', (a) => mat.mul(a, a)], ['A³', (a) => mat.mul(mat.mul(a, a), a)],
  ['adj A', (a) => mat.adjoint(a)], ['Rank A', (a) => mat.rank(a)], ['Trace A', (a) => mat.trace(a)], ['Row reduce A', (a) => mat.rref(a)], ['Eigenvalues A', (a) => mat.eigen(a)], ['k × A', (a, b, k) => mat.scale(a, k)],
];
const blank = () => Array.from({ length: 4 }, () => Array(4).fill(''));
function MatrixBox({ name, m, size, onSize, onChange }) {
  return (
    <div className="sc-matbox">
      <div className="sc-matbox-head">
        <b>{name}</b>
        {[0, 1].map((d) => (
          <select key={d} className="tl-select" aria-label={`${name}: ${d ? 'columns' : 'rows'}`} value={size[d]} onChange={(e) => onSize(put(size, d, Number(e.target.value)))}>
            {[1, 2, 3, 4].map((k) => <option key={k} value={k}>{k} {d ? 'col' : 'row'}</option>)}
          </select>
        ))}
      </div>
      <div className="sc-matrix is-edit" style={{ '--cols': size[1] }}>
        {m.slice(0, size[0]).flatMap((r, i) => r.slice(0, size[1]).map((v, j) => <Num key={`${i}-${j}`} value={v} onChange={(t) => onChange(put(m, i, put(r, j, t)))} label={`${name} row ${i + 1} column ${j + 1}`} />))}
      </div>
    </div>
  );
}
export function Matrices() {
  const [a, setA] = useState(blank);
  const [b, setB] = useState(blank);
  const [sa, setSa] = useState([3, 3]);
  const [sb, setSb] = useState([3, 3]);
  const [k, setK] = useState('2');
  const [op, setOp] = useState(null);
  const read = (m, s) => m.slice(0, s[0]).map((r) => r.slice(0, s[1]).map((v) => num(v)));
  const out = op == null ? {} : attempt(() => MAT_OPS[op][1](read(a, sa), read(b, sb), num(k)));
  const v = out.value;
  return (
    <>
      <div className="sc-two">
        <MatrixBox name="Matrix A" m={a} size={sa} onSize={setSa} onChange={setA} />
        <MatrixBox name="Matrix B" m={b} size={sb} onSize={setSb} onChange={setB} />
      </div>
      <label className="sc-inline">k = <Num value={k} onChange={setK} label="k" /></label>
      <div className="sc-ops">
        {MAT_OPS.map(([t], i) => <button key={t} type="button" className={op === i ? 'is-on' : ''} onClick={() => setOp(i)}>{t}</button>)}
      </div>
      <Oops>{out.error}</Oops>
      {v != null && (Array.isArray(v) ? (Array.isArray(v[0]) ? <Grid m={v} /> : <Rows rows={v.map((z, i) => [`λ${'₁₂₃₄'[i]}`, showRoot(z)])} />) : <Rows rows={[[MAT_OPS[op][0], nice(v)]]} />)}
    </>
  );
}

export function Vectors() {
  const [a, setA] = useState(['', '', '']);
  const [b, setB] = useState(['', '', '']);
  const ready = [...a, ...b].some((v) => v.trim());
  const out = ready ? attempt(() => vectors(a.map((v) => num(v)), b.map((v) => num(v)))) : {};
  const w = (v) => `(${v.map(nice).join(', ')})`;
  const o = out.value;
  return (
    <>
      <p className="tl-help">For 2D vectors, leave the k box empty.</p>
      {[['A', a, setA], ['B', b, setB]].map(([name, v, set]) => (
        <div className="sc-eq" key={name}>
          <b className="sc-lead">{name} =</b>
          {['i', 'j', 'k'].map((l, i) => (
            <span key={l}><Num value={v[i]} onChange={(t) => set(put(v, i, t))} label={`${name}, ${l}`} /><b>{l}</b>{i < 2 && <i>+</i>}</span>
          ))}
        </div>
      ))}
      <Oops>{out.error}</Oops>
      {o && (
        <Rows rows={[['A + B', w(o.add)], ['A − B', w(o.sub)], ['A · B', nice(o.dot)], ['A × B', w(o.cross)], ['|A|', exactForm(o.la) ? `${exactForm(o.la)}  =  ${fmt(o.la)}` : fmt(o.la)], ['|B|', exactForm(o.lb) ? `${exactForm(o.lb)}  =  ${fmt(o.lb)}` : fmt(o.lb)], ['Angle between', o.angle == null ? null : `${fmt(o.angle)}°`], ['Unit vector of A', o.unit && `(${o.unit.map((v) => fmt(Number(v.toFixed(8)))).join(', ')})`], ['Projection of A on B', o.projection == null ? null : fmt(o.projection)]]} />
      )}
    </>
  );
}

export function Statistics() {
  const [mode, setMode] = useState('one');
  const [x, setX] = useState('');
  const [y, setY] = useState('');
  const [at, setAt] = useState('');
  const need = mode === 'one' ? x.trim() : x.trim() && y.trim();
  const out = need ? attempt(() => (mode === 'xy' ? regression(numbers(x), numbers(y)) : stats(numbers(x), mode === 'freq' ? numbers(y) : null))) : {};
  const guess = attempt(() => (at.trim() ? num(at) : null));
  const o = out.value;
  return (
    <>
      <Seg label="Kind of data" items={[['one', 'List of numbers'], ['freq', 'With frequency'], ['xy', 'x and y (regression)']]} value={mode} onChange={setMode} />
      <div className="sc-two">
        <label className="tl-field"><span>{mode === 'xy' ? 'x values' : 'Numbers'}</span><textarea className="tl-input sc-area" rows={3} value={x} onChange={(e) => setX(e.target.value)} placeholder="2, 4, 4, 5, 7" /></label>
        {mode !== 'one' && <label className="tl-field"><span>{mode === 'xy' ? 'y values' : 'Frequency of each'}</span><textarea className="tl-input sc-area" rows={3} value={y} onChange={(e) => setY(e.target.value)} placeholder="1, 3, 2, 2, 1" /></label>}
      </div>
      <Oops>{out.error}</Oops>
      {o && mode !== 'xy' && (
        <Rows rows={[['Count n', o.n], ['Sum Σx', fmt(o.sum)], ['Σx²', fmt(o.sumSq)], ['Mean', fmt(o.mean)], ['Median', fmt(o.median)], ['Mode', o.mode.length ? o.mode.map((m) => fmt(m)).join(', ') : 'No mode'], ['Standard deviation σ', fmt(o.sigma)], ['Sample deviation s', o.s == null ? null : fmt(o.s)], ['Variance σ²', fmt(o.variance)], ['Smallest and biggest', `${fmt(o.min)} to ${fmt(o.max)}`], ['Range', fmt(o.max - o.min)], ['Quartiles Q1, Q3', o.q1 == null ? null : `${fmt(o.q1)}, ${fmt(o.q3)}`]]} />
      )}
      {o && mode === 'xy' && (
        <>
          <Rows rows={[['Best line', `y = ${fmt(o.a)} ${o.b < 0 ? '−' : '+'} ${fmt(Math.abs(o.b))}x`], ['Correlation r', o.r == null ? null : fmt(o.r)], ['r²', o.r == null ? null : fmt(o.r * o.r)], ['Mean of x, y', `${fmt(o.mx)}, ${fmt(o.my)}`], ['Σxy', fmt(o.sxy)], ['Pairs', o.n]]} />
          <label className="sc-inline">y when x = <Num value={at} onChange={setAt} label="x to predict" /> {guess.value != null && <b>{fmt(o.a + o.b * guess.value)}</b>}</label>
        </>
      )}
    </>
  );
}

export function Calculus() {
  const [f, setF] = useState('x^2+3x');
  const [v, setV] = useState({ at: '2', order: '1', from: '0', to: '3', a: '1', b: '10', guess: '1' });
  const set = (k) => (t) => setV({ ...v, [k]: t });
  const rad = { angle: 'rad' };
  const go = (work) => attempt(() => {
    const g = compile(f, rad);
    return work(g);
  });
  const real = (o) => (o.error ? <span className="sc-error">{o.error}</span> : <b>{fmt(o.value)}{exactForm(o.value) ? `  =  ${exactForm(o.value)}` : ''}</b>);
  const series = (name) => attempt(() => evaluate(`${name}(${f},${v.a},${v.b})`, rad).re);
  return (
    <>
      <label className="tl-field"><span>f(x) =</span><input className="tl-input" value={f} onChange={(e) => setF(e.target.value)} autoCapitalize="off" autoComplete="off" spellCheck={false} /></label>
      <p className="tl-help">Angles are in radians here. Use inf for infinity. Example: e^(-x^2), sin(x)/x, √(x+1).</p>
      <div className="sc-work">
        <div><span>Derivative <Seg label="Which derivative" items={[['1', '1st'], ['2', '2nd'], ['3', '3rd']]} value={v.order} onChange={set('order')} /> at x =</span><Num value={v.at} onChange={set('at')} label="Derivative at x" />{real(go((g) => derivative(g, num(v.at, rad), Number(v.order))))}</div>
        <div><span>∫ from</span><Num value={v.from} onChange={set('from')} label="Integral from" /><span>to</span><Num value={v.to} onChange={set('to')} label="Integral to" />{real(go((g) => integrate(g, num(v.from, rad), num(v.to, rad))))}</div>
        <div><span>Σ and Π, x from</span><Num value={v.a} onChange={set('a')} label="Sum from" /><span>to</span><Num value={v.b} onChange={set('b')} label="Sum to" /><span>Σ</span>{real(series('sum'))}<span>Π</span>{real(series('prod'))}</div>
        <div><span>f(x) = 0 near x =</span><Num value={v.guess} onChange={set('guess')} label="Guess" />{real(go((g) => solveNear(g, num(v.guess, rad))))}</div>
      </div>
    </>
  );
}

const COLORS = ['#dc2626', '#2563eb', '#16a34a'];
function niceStep(span) {
  const p = 10 ** Math.floor(Math.log10(span / 6));
  const k = span / 6 / p;
  return (k < 1.5 ? 1 : k < 3.5 ? 2 : k < 7.5 ? 5 : 10) * p;
}
export function Graph() {
  const [fs, setFs] = useState(['sin(x)', '', '']);
  const [lim, setLim] = useState(['-10', '10']);
  const [ylim, setYlim] = useState(['', '']);
  const [angle, setAngle] = useState('rad');
  const [step, setStep] = useState('1');
  const W = 640;
  const H = 380;
  const plot = useMemo(() => attempt(() => {
    const [x0, x1] = lim.map((v) => num(v));
    if (!(x1 > x0)) throw new Error('"x to" must be bigger than "x from"');
    const fns = fs.map((t) => (t.trim() ? compile(t.replace(/^\s*y\s*=/, ''), { angle }) : null));
    const N = 800;
    const data = fns.map((g) => (g ? Array.from({ length: N + 1 }, (_, i) => g(x0 + ((x1 - x0) * i) / N)) : null));
    const all = data.flat().filter((v) => v != null && Number.isFinite(v)).sort((a, b) => a - b);
    let y0 = ylim[0].trim() ? num(ylim[0]) : all.length ? all[Math.floor(all.length * 0.02)] : -5;
    let y1 = ylim[1].trim() ? num(ylim[1]) : all.length ? all[Math.ceil(all.length * 0.98) - 1] : 5;
    if (!ylim[0].trim() && !ylim[1].trim()) {
      const pad = (y1 - y0) * 0.12 || 1;
      [y0, y1] = [y0 - pad, y1 + pad];
    }
    if (!(y1 > y0)) throw new Error('"y to" must be bigger than "y from"');
    const X = (x) => ((x - x0) / (x1 - x0)) * W;
    const Y = (y) => H - ((y - y0) / (y1 - y0)) * H;
    const paths = data.map((d) => {
      if (!d) return '';
      let p = '';
      let pen = false;
      d.forEach((v, i) => {
        const jump = i && Math.abs(v - d[i - 1]) > (y1 - y0) * 1.5; // tan(x) must not draw a wall
        if (!Number.isFinite(v)) pen = false;
        else {
          p += `${pen && !jump ? 'L' : 'M'}${((i / N) * W).toFixed(1)},${Math.max(-H, Math.min(2 * H, Y(v))).toFixed(1)}`;
          pen = true;
        }
      });
      return p;
    });
    const ticks = (a, b) => {
      const s = niceStep(b - a);
      const out = [];
      for (let k = Math.ceil(a / s); k * s <= b; k += 1) out.push(Number((k * s).toPrecision(10)));
      return out;
    };
    const st = Math.abs(num(step)) || 1;
    const table = [];
    for (let i = 0; i <= 200 && x0 + i * st <= x1 + 1e-9; i += 1) {
      const x = Number((x0 + i * st).toPrecision(12));
      table.push([x, ...fns.map((g) => (g ? g(x) : null))]);
    }
    return { X, Y, paths, xt: ticks(x0, x1), yt: ticks(y0, y1), x0, x1, y0, y1, table, on: fns.map(Boolean) };
  }), [fs, lim, ylim, angle, step]);
  const g = plot.value;
  const cl = (v, a, b) => Math.max(a, Math.min(b, v));
  return (
    <>
      <div className="sc-fns">
        {fs.map((t, i) => (
          <label key={i}><b style={{ color: COLORS[i] }}>y{'₁₂₃'[i]} =</b><input className="tl-input" value={t} onChange={(e) => setFs(put(fs, i, e.target.value))} placeholder={['sin(x)', 'x^2', '2x+1'][i]} autoCapitalize="off" autoComplete="off" spellCheck={false} /></label>
        ))}
      </div>
      <div className="sc-eq">
        <Seg label="Angle unit" items={[['rad', 'RAD'], ['deg', 'DEG']]} value={angle} onChange={(v) => { setAngle(v); setLim(v === 'deg' ? ['-360', '360'] : ['-10', '10']); setStep(v === 'deg' ? '30' : '1'); }} />
        <span><b>x</b><Num value={lim[0]} onChange={(t) => setLim(put(lim, 0, t))} label="x from" /><i>to</i><Num value={lim[1]} onChange={(t) => setLim(put(lim, 1, t))} label="x to" /></span>
        <span><b>y</b><Num value={ylim[0]} onChange={(t) => setYlim(put(ylim, 0, t))} label="y from, empty is automatic" hint="auto" /><i>to</i><Num value={ylim[1]} onChange={(t) => setYlim(put(ylim, 1, t))} label="y to, empty is automatic" hint="auto" /></span>
      </div>
      <Oops>{plot.error}</Oops>
      {g && (
        <>
          <svg className="sc-graph" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Graph">
            {g.xt.map((x) => <g key={`x${x}`}><line x1={g.X(x)} x2={g.X(x)} y1={0} y2={H} className={x === 0 ? 'axis' : ''} /><text x={g.X(x) + 4} y={cl(g.Y(0) + 16, 16, H - 6)}>{fmt(x)}</text></g>)}
            {g.yt.map((y) => <g key={`y${y}`}><line x1={0} x2={W} y1={g.Y(y)} y2={g.Y(y)} className={y === 0 ? 'axis' : ''} />{y !== 0 && <text x={cl(g.X(0) + 5, 5, W - 50)} y={g.Y(y) - 4}>{fmt(y)}</text>}</g>)}
            {g.paths.map((p, i) => p && <path key={i} d={p} stroke={COLORS[i]} />)}
          </svg>
          <label className="sc-inline">Table, step <Num value={step} onChange={setStep} label="Table step" /></label>
          <div className="sc-table">
            <table>
              <thead><tr><th>x</th>{g.on.map((on, i) => on && <th key={i}>y{'₁₂₃'[i]}</th>)}</tr></thead>
              <tbody>{g.table.map((r) => <tr key={r[0]}><td>{fmt(r[0])}</td>{g.on.map((on, i) => on && <td key={i}>{Number.isFinite(r[i + 1]) ? fmt(Number(r[i + 1].toPrecision(8))) : '–'}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

export function NumberSystems() {
  const [base, setBase] = useState(10);
  const [bits, setBits] = useState(16);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const out = attempt(() => {
    const x = readBase(a, base);
    const y = readBase(b, base);
    const ways = (n) => BASES.map(([, k]) => {
      const s = (k === 10 || n >= 0n ? n : inBits(n, bits)).toString(k).toUpperCase();
      return k === 2 ? group(s, 4) : s;
    });
    const rows = [];
    if (x != null) rows.push(['A', ways(x)], [`NOT A (${bits} bit)`, ways(inBits(~x, bits))], ["2's complement", ways(inBits(-x, bits))]);
    if (x != null && y != null) {
      rows.push(['A + B', ways(x + y)], ['A − B', ways(x - y)], ['A × B', ways(x * y)]);
      if (y) rows.push(['A ÷ B', ways(x / y)], ['Remainder', ways(x % y)]);
      rows.push(['A AND B', ways(inBits(x & y, bits))], ['A OR B', ways(inBits(x | y, bits))], ['A XOR B', ways(inBits(x ^ y, bits))], ['A NAND B', ways(inBits(~(x & y), bits))], ['A NOR B', ways(inBits(~(x | y), bits))], ['A XNOR B', ways(inBits(~(x ^ y), bits))]);
    }
    return rows;
  });
  return (
    <>
      <div className="sc-eq">
        <Seg label="You are typing in" items={BASES.map(([t, k]) => [k, t])} value={base} onChange={setBase} />
        <Seg label="Bits" items={[8, 16, 32, 64].map((k) => [k, `${k} bit`])} value={bits} onChange={setBits} />
      </div>
      <div className="sc-eq">
        <span><b>A</b><Num wide value={a} onChange={setA} label="Number A" /></span>
        <span><b>B</b><Num wide value={b} onChange={setB} label="Number B" /></span>
      </div>
      <Oops>{out.error}</Oops>
      {out.value?.length > 0 && (
        <div className="sc-table">
          <table>
            <thead><tr><th></th>{BASES.map(([t]) => <th key={t}>{t}</th>)}</tr></thead>
            <tbody>{out.value.map(([k, v]) => <tr key={k}><th>{k}</th>{v.map((s, i) => <td key={i}>{s}</td>)}</tr>)}</tbody>
          </table>
        </div>
      )}
    </>
  );
}

export function Convert() {
  const [kind, setKind] = useState('Length');
  const units = Object.keys(UNITS[kind]);
  const [from, setFrom] = useState('metre');
  const [v, setV] = useState('1');
  const f = units.includes(from) ? from : units[0];
  const out = attempt(() => {
    const n = num(v);
    return units.map((u) => [u, fmt(convert(kind, n, f, u))]);
  });
  return (
    <>
      <div className="tl-row">
        <label className="tl-field"><span>What</span><select className="tl-select" value={kind} onChange={(e) => setKind(e.target.value)}>{Object.keys(UNITS).map((k) => <option key={k}>{k}</option>)}</select></label>
        <label className="tl-field"><span>How much</span><input className="tl-input" value={v} onChange={(e) => setV(e.target.value)} autoComplete="off" /></label>
        <label className="tl-field"><span>From</span><select className="tl-select" value={f} onChange={(e) => setFrom(e.target.value)}>{units.map((u) => <option key={u}>{u}</option>)}</select></label>
      </div>
      <Oops>{out.error}</Oops>
      {out.value && <Rows rows={out.value.filter(([u]) => u !== f)} />}
    </>
  );
}

export function Constants({ onUse }) {
  return (
    <>
      <p className="tl-help">Tap one to put it in your sum.</p>
      <div className="sc-consts">
        {CONSTANTS.map(([s, name, val, unit]) => (
          <button key={name} type="button" onClick={() => onUse(String(val).replace('e+', 'E').replace('e', 'E'))}>
            <b>{s}</b>
            <span>{name}<small>{show({ re: val, im: 0 }, val > 1e6 || val < 1e-3 ? 'sci' : 'norm')} {unit}</small></span>
          </button>
        ))}
      </div>
    </>
  );
}
