/** Equations, matrices, vectors, statistics, number systems and units for the Scientific Calculator. Plain numbers in, plain numbers out. */
import { CalcError, abs, add, c, clean, div, mul, sub, tidy } from './engine';

const fail = (m) => {
  throw new CalcError(m);
};

/* ---------- equations ---------- */
/** Roots of a polynomial, highest power first: [1, -3, 2] -> 2 and 1. Complex ones too. */
export function polyRoots(coefs) {
  const a = [...coefs];
  while (a.length && a[0] === 0) a.shift();
  if (a.length < 2) fail('The first number cannot be 0');
  const zeros = [];
  while (a[a.length - 1] === 0) {
    a.pop();
    zeros.push(c(0));
  }
  const n = a.length - 1;
  if (n === 0) return zeros;
  if (n === 1) return [c(-a[1] / a[0]), ...zeros];
  if (n === 2) {
    const [p, q, s] = a;
    const d = q * q - 4 * p * s;
    if (d < 0) return [c(-q / (2 * p) + 0, Math.sqrt(-d) / Math.abs(2 * p)), c(-q / (2 * p) + 0, -Math.sqrt(-d) / Math.abs(2 * p)), ...zeros];
    const t = -0.5 * (q + (q < 0 ? -1 : 1) * Math.sqrt(d)); // no loss of digits when q is big
    return [...[c(t / p), c(s / t)].sort((x, y) => y.re - x.re), ...zeros];
  }
  // Durand-Kerner: all roots at once
  const m = a.map((v) => v / a[0]);
  const f = (z) => m.reduce((s, k) => add(mul(s, z), c(k)), c(0));
  const size = 1 + Math.max(...m.slice(1).map(Math.abs));
  let z = m.slice(1).map((_, i) => c(size * 0.7 * Math.cos((2 * Math.PI * i) / n + 0.4), size * 0.7 * Math.sin((2 * Math.PI * i) / n + 0.4)));
  for (let it = 0; it < 2000; it += 1) {
    let move = 0;
    z = z.map((zi, i) => {
      const den = z.reduce((s, zj, j) => (j === i ? s : mul(s, sub(zi, zj))), c(1));
      if (abs(den) === 0) return add(zi, c(1e-6, 1e-6));
      const step = div(f(zi), den);
      move = Math.max(move, abs(step));
      return sub(zi, step);
    });
    if (move < 1e-15 * size) break;
  }
  // roots that are the same come out as a small cluster: use the middle of it
  const used = new Set();
  const out = [];
  z.forEach((zi, i) => {
    if (used.has(i)) return;
    const near = z.map((_, j) => j).filter((j) => !used.has(j) && abs(sub(zi, z[j])) < 1e-3 * Math.max(1, abs(zi)));
    const mid = near.reduce((s, j) => add(s, z[j]), c(0));
    const avg = near.length > 1 ? sharpen(m, near.length, c(mid.re / near.length, mid.im / near.length)) : zi;
    const same = near.length > 1 && abs(f(avg)) < 1e-9 * size ** 2;
    (same ? near : [i]).forEach((j) => {
      used.add(j);
      const v = same ? avg : z[j];
      const tol = same ? 1e-6 : 1e-10;
      const w = clean(c(tidy(v.re, tol), Math.abs(v.im) < tol * Math.max(1, abs(v)) ? 0 : tidy(v.im, tol)));
      out.push(w);
    });
  });
  return [...out, ...zeros].sort((x, y) => (x.im === 0) === (y.im === 0) ? y.re - x.re || y.im - x.im : x.im === 0 ? -1 : 1);
}

/** A root that repeats k times is a simple root of the (k-1)th derivative: Newton finds it exactly there. */
function sharpen(poly, k, start) {
  const slope = (p) => p.slice(0, -1).map((v, i) => v * (p.length - 1 - i));
  let p = poly;
  for (let i = 1; i < k; i += 1) p = slope(p);
  const d = slope(p);
  const at = (q, z) => q.reduce((s, v) => add(mul(s, z), c(v)), c(0));
  let z = start;
  for (let i = 0; i < 20; i += 1) {
    const b = at(d, z);
    if (abs(b) === 0) break;
    z = sub(z, div(at(p, z), b));
  }
  return z;
}

/** Straight-line equations: rows of [a, b, ..., total]. */
export function linearSolve(rows) {
  const n = rows.length;
  const { m, rank } = reduce(rows, n);
  if (rank < n) {
    const bad = m.some((row) => row.slice(0, n).every((v) => v === 0) && row[n] !== 0);
    fail(bad ? 'No solution: these equations do not agree' : 'Many solutions: two of these equations say the same thing');
  }
  return m.map((row) => tidy(row[n]));
}

/* ---------- matrices ---------- */
/** Row reduction with the biggest pivot first, using the first `cols` columns. */
function reduce(rows, cols) {
  const m = rows.map((x) => [...x]);
  const big = Math.max(1e-300, ...m.flat().map(Math.abs));
  let rank = 0;
  let sign = 1;
  let detP = 1;
  for (let col = 0; col < cols && rank < m.length; col += 1) {
    let piv = rank;
    for (let i = rank + 1; i < m.length; i += 1) if (Math.abs(m[i][col]) > Math.abs(m[piv][col])) piv = i;
    if (Math.abs(m[piv][col]) < 1e-12 * big) {
      for (let i = rank; i < m.length; i += 1) m[i][col] = 0;
      continue;
    }
    if (piv !== rank) {
      [m[piv], m[rank]] = [m[rank], m[piv]];
      sign = -sign;
    }
    const p = m[rank][col];
    detP *= p;
    m[rank] = m[rank].map((v) => v / p);
    for (let i = 0; i < m.length; i += 1) {
      if (i === rank) continue;
      const k = m[i][col];
      if (k) m[i] = m[i].map((v, j) => {
        const w = v - k * m[rank][j];
        return Math.abs(w) < 1e-12 * big ? 0 : w;
      });
    }
    rank += 1;
  }
  return { m, rank, det: detP * sign };
}
const square = (a) => (a.length === a[0].length ? a.length : fail('This needs a square matrix (same rows and columns)'));
const each = (a, f) => a.map((row, i) => row.map((v, j) => tidy(f(v, i, j))));
export const mat = {
  add: (a, b) => (a.length === b.length && a[0].length === b[0].length ? each(a, (v, i, j) => v + b[i][j]) : fail('A and B must have the same size')),
  sub: (a, b) => (a.length === b.length && a[0].length === b[0].length ? each(a, (v, i, j) => v - b[i][j]) : fail('A and B must have the same size')),
  mul: (a, b) => (a[0].length === b.length ? a.map((row) => b[0].map((_, j) => tidy(row.reduce((s, v, k) => s + v * b[k][j], 0)))) : fail('Columns of the first must equal rows of the second')),
  scale: (a, k) => each(a, (v) => v * k),
  transpose: (a) => a[0].map((_, j) => a.map((row) => row[j])),
  det: (a) => {
    const n = square(a);
    const x = reduce(a, n);
    return x.rank < n ? 0 : tidy(x.det, 1e-12);
  },
  inverse: (a) => {
    const n = square(a);
    const x = reduce(a.map((row, i) => [...row, ...row.map((_, j) => (i === j ? 1 : 0))]), n);
    if (x.rank < n) fail('No inverse: the determinant is 0');
    return x.m.map((row) => row.slice(n).map((v) => tidy(v)));
  },
  rank: (a) => reduce(a, a[0].length).rank,
  trace: (a) => square(a) && tidy(a.reduce((s, row, i) => s + row[i], 0)),
  rref: (a) => each(reduce(a, a[0].length).m, (v) => v),
  adjoint: (a) => {
    const n = square(a);
    if (n === 1) return [[1]];
    return a.map((_, i) => a.map((__, j) => tidy(((i + j) % 2 ? -1 : 1) * mat.det(a.filter((___, y) => y !== j).map((row) => row.filter((____, x) => x !== i))))));
  },
  /** Eigenvalues from the characteristic polynomial (Faddeev-LeVerrier). */
  eigen: (a) => {
    const n = square(a);
    const coef = [1];
    let m = a.map((row) => row.map(() => 0));
    for (let k = 1; k <= n; k += 1) {
      m = mat.mul(a, m).map((row, i) => row.map((v, j) => v + (i === j ? coef[k - 1] : 0)));
      coef[k] = -mat.trace(mat.mul(a, m)) / k + 0;
    }
    return polyRoots(coef);
  },
};

/* ---------- vectors ---------- */
export function vectors(a, b) {
  const dot = a.reduce((s, v, i) => s + v * b[i], 0);
  const la = Math.hypot(...a);
  const lb = Math.hypot(...b);
  return {
    add: a.map((v, i) => tidy(v + b[i])),
    sub: a.map((v, i) => tidy(v - b[i])),
    dot: tidy(dot),
    cross: [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]].map((v) => tidy(v)),
    la,
    lb,
    angle: la && lb ? tidy((Math.acos(Math.max(-1, Math.min(1, dot / (la * lb)))) * 180) / Math.PI, 1e-12) : null,
    unit: la ? a.map((v) => v / la) : null,
    projection: lb ? dot / lb : null,
  };
}

/* ---------- statistics ---------- */
export const numbers = (text) => {
  const parts = text.split(/[\s,;]+/).filter(Boolean);
  return parts.map((p) => (Number.isFinite(Number(p)) ? Number(p) : fail(`"${p}" is not a number`)));
};
export function stats(values, freq) {
  if (freq && freq.length !== values.length) fail(`Give one frequency for each value (${values.length} values, ${freq.length} frequencies)`);
  if (freq?.some((f) => f < 0 || !Number.isInteger(f))) fail('Frequencies are whole numbers, 0 or more');
  const pairs = values.map((v, i) => [v, freq ? freq[i] : 1]).filter((p) => p[1] > 0).sort((a, b) => a[0] - b[0]);
  const n = pairs.reduce((s, p) => s + p[1], 0);
  if (!n) fail('Type some numbers first');
  const sum = pairs.reduce((s, [v, f]) => s + v * f, 0);
  const sumSq = pairs.reduce((s, [v, f]) => s + v * v * f, 0);
  const mean = sum / n;
  const dev = pairs.reduce((s, [v, f]) => s + (v - mean) ** 2 * f, 0);
  const at = (k) => {
    let seen = 0;
    for (const [v, f] of pairs) {
      seen += f;
      if (k < seen) return v;
    }
    return pairs[pairs.length - 1][0];
  };
  const middle = (from, count) => (count % 2 ? at(from + (count - 1) / 2) : (at(from + count / 2 - 1) + at(from + count / 2)) / 2);
  const half = Math.floor(n / 2);
  const counts = new Map();
  pairs.forEach(([v, f]) => counts.set(v, (counts.get(v) || 0) + f));
  const top = Math.max(...counts.values());
  const mode = top > 1 && !(counts.size > 1 && [...counts.values()].every((k) => k === top)) ? [...counts].filter(([, k]) => k === top).map(([v]) => v) : [];
  return {
    n, sum: tidy(sum), sumSq: tidy(sumSq), mean: tidy(mean), median: middle(0, n), mode,
    sigma: Math.sqrt(dev / n), s: n > 1 ? Math.sqrt(dev / (n - 1)) : null, variance: tidy(dev / n),
    min: pairs[0][0], max: pairs[pairs.length - 1][0], q1: n > 1 ? middle(0, half) : null, q3: n > 1 ? middle(n - half, half) : null,
  };
}
/** Best line y = a + bx, and how well it fits. */
export function regression(x, y) {
  if (x.length !== y.length) fail(`x has ${x.length} numbers and y has ${y.length}: they must match`);
  if (x.length < 2) fail('Give at least 2 pairs');
  const n = x.length;
  const mx = x.reduce((s, v) => s + v, 0) / n;
  const my = y.reduce((s, v) => s + v, 0) / n;
  const sxx = x.reduce((s, v) => s + (v - mx) ** 2, 0);
  const syy = y.reduce((s, v) => s + (v - my) ** 2, 0);
  const sxy = x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0);
  if (!sxx) fail('All the x values are the same');
  const b = sxy / sxx;
  return { n, mx, my, b: tidy(b), a: tidy(my - b * mx), r: syy ? tidy(sxy / Math.sqrt(sxx * syy)) : null, sxy: tidy(x.reduce((s, v, i) => s + v * y[i], 0)) };
}

/* ---------- number systems (whole numbers of any length) ---------- */
export const BASES = [['Decimal', 10], ['Binary', 2], ['Octal', 8], ['Hexadecimal', 16]];
export function readBase(text, base) {
  const s = text.replace(/[\s_]/g, '').toLowerCase();
  if (!s) return null;
  const neg = s.startsWith('-');
  const digits = neg ? s.slice(1) : s;
  const ok = '0123456789abcdef'.slice(0, base);
  let out = 0n;
  if (!digits) return null;
  for (const d of digits) {
    const v = ok.indexOf(d);
    if (v < 0) fail(`"${d.toUpperCase()}" cannot be used in ${BASES.find((b) => b[1] === base)[0].toLowerCase()}`);
    out = out * BigInt(base) + BigInt(v);
  }
  return neg ? -out : out;
}
/** Two's complement in 8, 16, 32 or 64 bits, for negative numbers and NOT. */
export const inBits = (n, bits) => BigInt.asUintN(bits, n);
export const group = (s, n) => s.replace(new RegExp(`\\B(?=(.{${n}})+$)`, 'g'), ' ');

/* ---------- units: how many of the base unit one of these is ---------- */
export const UNITS = {
  Length: { metre: 1, kilometre: 1000, centimetre: 0.01, millimetre: 0.001, micrometre: 1e-6, nanometre: 1e-9, inch: 0.0254, foot: 0.3048, yard: 0.9144, mile: 1609.344, 'nautical mile': 1852 },
  Mass: { kilogram: 1, gram: 0.001, milligram: 1e-6, tonne: 1000, quintal: 100, pound: 0.45359237, ounce: 0.028349523125 },
  Area: { 'square metre': 1, 'square kilometre': 1e6, 'square centimetre': 1e-4, 'square millimetre': 1e-6, hectare: 1e4, acre: 4046.8564224, 'square foot': 0.09290304, 'square inch': 0.00064516 },
  Volume: { litre: 1, millilitre: 0.001, 'cubic metre': 1000, 'cubic centimetre': 0.001, 'cubic foot': 28.316846592, 'cubic inch': 0.016387064, 'US gallon': 3.785411784, 'UK gallon': 4.54609 },
  Speed: { 'metre/second': 1, 'km/hour': 1 / 3.6, 'mile/hour': 0.44704, knot: 1852 / 3600, 'foot/second': 0.3048 },
  Time: { second: 1, millisecond: 0.001, minute: 60, hour: 3600, day: 86400, week: 604800, 'year (365 days)': 31536000 },
  Force: { newton: 1, kilonewton: 1000, dyne: 1e-5, 'kilogram-force': 9.80665, 'pound-force': 4.4482216152605 },
  Pressure: { pascal: 1, kilopascal: 1000, megapascal: 1e6, bar: 1e5, atmosphere: 101325, 'mm of mercury': 133.322387415, psi: 6894.757293168361 },
  Energy: { joule: 1, kilojoule: 1000, calorie: 4.184, kilocalorie: 4184, 'watt-hour': 3600, 'kilowatt-hour': 3.6e6, 'electron-volt': 1.602176634e-19, BTU: 1055.05585262 },
  Power: { watt: 1, kilowatt: 1000, megawatt: 1e6, 'horsepower (metric)': 735.49875, 'horsepower (UK)': 745.6998715822702 },
  Temperature: { Celsius: null, Fahrenheit: null, Kelvin: null },
  Angle: { degree: Math.PI / 180, radian: 1, gradian: Math.PI / 200, 'arc minute': Math.PI / 10800, 'arc second': Math.PI / 648000, turn: 2 * Math.PI },
  Data: { byte: 1, bit: 0.125, 'KB (1000)': 1e3, 'MB (1000²)': 1e6, 'GB (1000³)': 1e9, 'KiB (1024)': 1024, 'MiB (1024²)': 1048576, 'GiB (1024³)': 1073741824 },
};
export function convert(kind, value, from, to) {
  if (kind !== 'Temperature') return from === to ? value : tidy((value * UNITS[kind][from]) / UNITS[kind][to]);
  const k = from === 'Celsius' ? value + 273.15 : from === 'Fahrenheit' ? ((value - 32) * 5) / 9 + 273.15 : value;
  if (k < -1e-9) fail('This is below absolute zero');
  return Number((to === 'Celsius' ? k - 273.15 : to === 'Fahrenheit' ? ((k - 273.15) * 9) / 5 + 32 : k).toPrecision(13));
}

/** [symbol, name, value, unit] (CODATA 2018 / SI 2019) */
export const CONSTANTS = [
  ['c', 'Speed of light', 299792458, 'm/s'],
  ['g', 'Gravity on Earth', 9.80665, 'm/s²'],
  ['G', 'Gravitational constant', 6.6743e-11, 'N·m²/kg²'],
  ['h', 'Planck constant', 6.62607015e-34, 'J·s'],
  ['ħ', 'Reduced Planck constant', 1.054571817e-34, 'J·s'],
  ['e', 'Charge of an electron', 1.602176634e-19, 'C'],
  ['mₑ', 'Mass of an electron', 9.1093837015e-31, 'kg'],
  ['mₚ', 'Mass of a proton', 1.67262192369e-27, 'kg'],
  ['mₙ', 'Mass of a neutron', 1.67492749804e-27, 'kg'],
  ['Nₐ', 'Avogadro number', 6.02214076e23, '/mol'],
  ['R', 'Gas constant', 8.314462618, 'J/(mol·K)'],
  ['k', 'Boltzmann constant', 1.380649e-23, 'J/K'],
  ['F', 'Faraday constant', 96485.33212, 'C/mol'],
  ['ε₀', 'Permittivity of space', 8.8541878128e-12, 'F/m'],
  ['μ₀', 'Permeability of space', 1.25663706212e-6, 'N/A²'],
  ['σ', 'Stefan-Boltzmann constant', 5.670374419e-8, 'W/(m²·K⁴)'],
  ['R∞', 'Rydberg constant', 10973731.56816, '/m'],
  ['a₀', 'Bohr radius', 5.29177210903e-11, 'm'],
  ['u', 'Atomic mass unit', 1.6605390666e-27, 'kg'],
  ['atm', 'Standard atmosphere', 101325, 'Pa'],
];
