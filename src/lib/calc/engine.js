/**
 * The brain of the Scientific Calculator: reads what was typed and works it out. No eval() anywhere.
 * Every value is a complex number { re, im }; ordinary answers simply have im = 0.
 *
 *   evaluate('2sin(30)+√(16)', { angle: 'deg', vars: { A: c(5) } })  ->  { re: 5, im: 0 }
 *
 * To add a function: add one line to FN below (args are complex; use r() when only a real number makes sense).
 */
export const c = (re, im = 0) => ({ re, im });
export class CalcError extends Error {}
const fail = (m) => {
  throw new CalcError(m);
};
const TINY = 1e-13;

/** The number as a real one, or a clear message. */
const r = (z, what = 'This') => (Math.abs(z.im) > 1e-12 * Math.max(1, Math.abs(z.re)) ? fail(`${what} needs a real number`) : z.re);
const int = (z, what) => {
  const n = r(z, what);
  if (Math.abs(n - Math.round(n)) > 1e-9) fail(`${what} needs a whole number`);
  return Math.round(n);
};

/* ---------- complex arithmetic ---------- */
export const add = (a, b) => c(a.re + b.re, a.im + b.im);
export const sub = (a, b) => c(a.re - b.re, a.im - b.im);
export const mul = (a, b) => (a.im === 0 && b.im === 0 ? c(a.re * b.re) : c(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re));
export const div = (a, b) => {
  if (b.re === 0 && b.im === 0) fail('Cannot divide by zero');
  if (a.im === 0 && b.im === 0) return c(a.re / b.re);
  const d = b.re * b.re + b.im * b.im;
  return c((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d);
};
export const abs = (z) => Math.hypot(z.re, z.im);
const cexp = (z) => (z.im === 0 ? c(Math.exp(z.re)) : c(Math.exp(z.re) * Math.cos(z.im), Math.exp(z.re) * Math.sin(z.im)));
const cln = (z) => {
  if (z.re === 0 && z.im === 0) fail('log of 0 is not defined');
  return z.im === 0 && z.re > 0 ? c(Math.log(z.re)) : c(Math.log(abs(z)), Math.atan2(z.im, z.re));
};
const csqrt = (z) => {
  if (z.im === 0) return z.re >= 0 ? c(Math.sqrt(z.re)) : c(0, Math.sqrt(-z.re));
  const m = abs(z);
  const re = Math.sqrt((m + z.re) / 2);
  return c(re, (z.im < 0 ? -1 : 1) * Math.sqrt((m - z.re) / 2));
};

/** p/q close to x (continued fractions), or null. */
export function toFraction(x, maxDen = 9999, tol = 1e-11) {
  if (!Number.isFinite(x) || Math.abs(x) > 1e9) return null;
  const s = x < 0 ? -1 : 1;
  const v = Math.abs(x);
  let [h0, h1, k0, k1, rest] = [0, 1, 1, 0, v];
  for (let i = 0; i < 40; i += 1) {
    const a = Math.floor(rest);
    [h0, h1] = [h1, a * h1 + h0];
    [k0, k1] = [k1, a * k1 + k0];
    if (k1 > maxDen) return null;
    if (Math.abs(h1 / k1 - v) <= tol * Math.max(1, v)) return [s * h1, k1];
    if (rest === a) return null;
    rest = 1 / (rest - a);
  }
  return null;
}

export function pow(a, b) {
  if (a.im === 0 && b.im === 0) {
    if (a.re === 0) return b.re > 0 ? c(0) : b.re === 0 ? fail('0⁰ is not defined') : fail('Cannot divide by zero');
    if (a.re > 0 || Number.isInteger(b.re)) return c(a.re ** b.re);
    const f = toFraction(b.re, 99);
    if (f && f[1] % 2 === 1) return c((f[0] % 2 === 0 ? 1 : -1) * Math.abs(a.re) ** b.re); // (-8)^(1/3) = -2
  }
  if (b.im === 0 && Number.isInteger(b.re) && Math.abs(b.re) <= 200) {
    let out = c(1);
    for (let i = 0; i < Math.abs(b.re); i += 1) out = mul(out, a);
    return b.re < 0 ? div(c(1), out) : out;
  }
  if (a.re === 0 && a.im === 0) return c(0);
  return cexp(mul(b, cln(a)));
}

/* ---------- whole numbers, chance ---------- */
const LANCZOS = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
function gamma(x) {
  if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gamma(1 - x));
  const y = x - 1;
  const t = y + 7.5;
  const s = LANCZOS.reduce((a, g, i) => (i ? a + g / (y + i) : g), 0);
  return Math.sqrt(2 * Math.PI) * t ** (y + 0.5) * Math.exp(-t) * s;
}
export function factorial(n) {
  if (Number.isInteger(n)) {
    if (n < 0) fail('Factorial needs 0 or more');
    if (n > 170) fail('Too big: factorial works up to 170');
    let out = 1;
    for (let i = 2; i <= n; i += 1) out *= i;
    return out;
  }
  if (n > 170) fail('Too big: factorial works up to 170');
  return gamma(n + 1);
}
export const gcd = (a, b) => {
  let [x, y] = [Math.abs(a), Math.abs(b)];
  while (y) [x, y] = [y, x % y];
  return x;
};
function choose(n, k) {
  if (n < 0 || k < 0) fail('nCr and nPr need 0 or more');
  if (k > n) return 0;
  const m = Math.min(k, n - k);
  let out = 1;
  for (let i = 1; i <= m; i += 1) out = (out * (n - m + i)) / i;
  return out < 9e15 ? Math.round(out) : out;
}
function permute(n, k) {
  if (n < 0 || k < 0) fail('nCr and nPr need 0 or more');
  if (k > n) return 0;
  let out = 1;
  for (let i = 0; i < k && Number.isFinite(out); i += 1) out *= n - i;
  return out;
}
/** Area under the normal curve left of z (Simpson from 0; past 8 it is 0 or 1). */
export function normalCdf(z) {
  if (z > 8) return 1;
  if (z < -8) return 0;
  const n = 400;
  const h = z / n;
  const f = (t) => Math.exp((-t * t) / 2);
  let s = f(0) + f(z);
  for (let i = 1; i < n; i += 1) s += (i % 2 ? 4 : 2) * f(i * h);
  return 0.5 + (s * h) / 3 / Math.sqrt(2 * Math.PI);
}

/* ---------- angles ---------- */
const HALF = { deg: 180, rad: Math.PI, grad: 200 }; // what half a turn is
const toRad = (x, u) => (u === 'rad' ? x : ((x % (2 * HALF[u])) * Math.PI) / HALF[u]);
const fromRad = (x, u) => (u === 'rad' ? x : (x * HALF[u]) / Math.PI);
const snap = (v, x) => (Math.abs(v) < 1e-15 * Math.max(1, Math.abs(x)) && Math.abs(x) > 1e-3 ? 0 : v);
const sinR = (x) => snap(Math.sin(x), x);
const cosR = (x) => snap(Math.cos(x), x);
const csin = (z) => c(Math.sin(z.re) * Math.cosh(z.im), Math.cos(z.re) * Math.sinh(z.im));
const ccos = (z) => c(Math.cos(z.re) * Math.cosh(z.im), -Math.sin(z.re) * Math.sinh(z.im));
const sinU = (z, e) => (z.im ? csin(z) : c(sinR(toRad(z.re, e.angle))));
const cosU = (z, e) => (z.im ? ccos(z) : c(cosR(toRad(z.re, e.angle))));
const ratio = (a, b) => (abs(b) === 0 ? fail('Not defined at this angle') : div(a, b));
const arc = (name, f, lo, hi) => (z, e) => {
  const x = r(z, name);
  if (x < lo || x > hi) fail(`${name} needs a number from ${lo} to ${hi}`);
  return c(fromRad(f(x), e.angle));
};
const real = (name, f) => (...a) => c(f(...a.slice(0, -1).map((z) => r(z, name))));
const whole = (name, f) => (...a) => c(f(...a.slice(0, -1).map((z) => int(z, name))));

/* ---------- the functions: name -> [fewest args, most args, work(args..., env)] ---------- */
const FN = {
  sin: [1, 1, sinU],
  cos: [1, 1, cosU],
  tan: [1, 1, (z, e) => ratio(sinU(z, e), cosU(z, e))],
  sec: [1, 1, (z, e) => ratio(c(1), cosU(z, e))],
  csc: [1, 1, (z, e) => ratio(c(1), sinU(z, e))],
  cot: [1, 1, (z, e) => ratio(cosU(z, e), sinU(z, e))],
  asin: [1, 1, arc('sin⁻¹', Math.asin, -1, 1)],
  acos: [1, 1, arc('cos⁻¹', Math.acos, -1, 1)],
  atan: [1, 1, (z, e) => c(fromRad(Math.atan(r(z, 'tan⁻¹')), e.angle))],
  sinh: [1, 1, (z) => (z.im ? div(sub(cexp(z), cexp(c(-z.re, -z.im))), c(2)) : c(Math.sinh(z.re)))],
  cosh: [1, 1, (z) => (z.im ? div(add(cexp(z), cexp(c(-z.re, -z.im))), c(2)) : c(Math.cosh(z.re)))],
  tanh: [1, 1, (z) => (z.im ? div(sub(cexp(z), cexp(c(-z.re, -z.im))), add(cexp(z), cexp(c(-z.re, -z.im)))) : c(Math.tanh(z.re)))],
  asinh: [1, 1, real('sinh⁻¹', Math.asinh)],
  acosh: [1, 1, real('cosh⁻¹', (x) => (x < 1 ? fail('cosh⁻¹ needs 1 or more') : Math.acosh(x)))],
  atanh: [1, 1, real('tanh⁻¹', (x) => (Math.abs(x) >= 1 ? fail('tanh⁻¹ needs a number between -1 and 1') : Math.atanh(x)))],
  ln: [1, 1, (z) => cln(z)],
  log: [1, 1, (z) => (z.im === 0 && z.re > 0 ? c(Math.log10(z.re)) : div(cln(z), c(Math.LN10)))],
  logb: [2, 2, (b, x) => (b.im === 0 && x.im === 0 && b.re === 2 && x.re > 0 ? c(Math.log2(x.re)) : ratio(cln(x), cln(b)))],
  exp: [1, 1, (z) => cexp(z)],
  sqrt: [1, 1, (z) => csqrt(z)],
  cbrt: [1, 1, (z) => (z.im ? pow(z, c(1 / 3)) : c(Math.cbrt(z.re)))],
  root: [2, 2, (n, x) => (n.im === 0 && n.re === 2 ? csqrt(x) : n.im === 0 && n.re === 3 && x.im === 0 ? c(Math.cbrt(x.re)) : pow(x, div(c(1), n)))],
  abs: [1, 1, (z) => c(abs(z))],
  arg: [1, 1, (z, e) => c(fromRad(Math.atan2(z.im, z.re), e.angle))],
  conj: [1, 1, (z) => c(z.re, -z.im)],
  re: [1, 1, (z) => c(z.re)],
  im: [1, 1, (z) => c(z.im)],
  nPr: [2, 2, whole('nPr', permute)],
  nCr: [2, 2, whole('nCr', choose)],
  gcd: [2, 9, whole('GCD', (...a) => a.reduce(gcd))],
  lcm: [2, 9, whole('LCM', (...a) => a.reduce((x, y) => (x && y ? Math.abs(x * y) / gcd(x, y) : 0)))],
  mod: [2, 2, real('mod', (a, b) => (b === 0 ? fail('Cannot divide by zero') : a - b * Math.floor(a / b)))],
  floor: [1, 1, real('floor', Math.floor)],
  ceil: [1, 1, real('ceil', Math.ceil)],
  round: [1, 2, real('round', (x, n = 0) => Number(`${Math.round(Number(`${x}e${n}`))}e${-n}`))],
  sign: [1, 1, real('sign', Math.sign)],
  min: [1, 20, real('min', Math.min)],
  max: [1, 20, real('max', Math.max)],
  ran: [0, 0, () => c(Math.floor(Math.random() * 1000) / 1000)],
  ranint: [2, 2, whole('ranint', (a, b) => a + Math.floor(Math.random() * (b - a + 1)))],
  pol: null, // reserved: polar form is shown under every complex answer
  normcdf: [1, 1, real('normcdf', normalCdf)],
  binom: [3, 3, (n, p, k) => c(choose(int(n, 'binom'), int(k, 'binom')) * r(p) ** int(k) * (1 - r(p)) ** (int(n) - int(k)))],
  poisson: [2, 2, (m, k) => c((Math.exp(-r(m)) * r(m) ** int(k, 'poisson')) / factorial(int(k)))],
};
delete FN.pol;
// these take a formula in x, so the formula is worked out again and again
const LAZY = { diff: [2, 3], integ: [3, 3], sum: [3, 3], prod: [3, 3], solve: [2, 2] };
const CONSTS = { π: Math.PI, pi: Math.PI, e: Math.E, inf: Infinity, '∞': Infinity };
export const VARS = ['A', 'B', 'C', 'D', 'M', 'x', 'y'];
export const FUNCTIONS = [...Object.keys(FN), ...Object.keys(LAZY)].sort((a, b) => b.length - a.length);
const NAMES = [...Object.keys(FN), ...Object.keys(LAZY), ...Object.keys(CONSTS), ...VARS, 'Ans', 'i'].sort((a, b) => b.length - a.length);

/* ---------- reading ---------- */
function tokenize(src) {
  const s = src.replace(/[×∙·]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/²/g, '^2').replace(/³/g, '^3').replace(/⁻¹/g, '^(-1)');
  const out = [];
  let i = 0;
  while (i < s.length) {
    const rest = s.slice(i);
    if (/^\s/.test(rest)) {
      i += 1;
      continue;
    }
    // 30°15′20″ -> degrees
    const dms = /^(\d+(?:\.\d+)?)°(?:(\d+(?:\.\d+)?)[′'](?:(\d+(?:\.\d+)?)[″"])?)?/.exec(rest);
    if (dms) {
      out.push({ t: 'num', v: Number(dms[1]) + Number(dms[2] || 0) / 60 + Number(dms[3] || 0) / 3600 });
      i += dms[0].length;
      continue;
    }
    const num = /^(\d+\.?\d*|\.\d+)(E[+-]?\d+)?/.exec(rest);
    if (num) {
      if (rest[num[0].length] === '.') fail('Check the decimal point');
      out.push({ t: 'num', v: Number(num[0]) });
      i += num[0].length;
      continue;
    }
    if (rest[0] === '√' || rest[0] === '∛') {
      out.push({ t: 'name', v: rest[0] === '√' ? 'sqrt' : 'cbrt' });
      i += 1;
      continue;
    }
    const name = NAMES.find((n) => rest.startsWith(n));
    if (name) {
      out.push({ t: 'name', v: name });
      i += name.length;
      continue;
    }
    if ('+-*/^⌃!%(),='.includes(rest[0])) {
      out.push({ t: rest[0] });
      i += 1;
      continue;
    }
    fail(`"${rest[0]}" is not understood here`);
  }
  return out;
}

export function parse(src) {
  const toks = tokenize(src);
  let p = 0;
  const peek = () => toks[p]?.t;
  const isAtom = () => ['num', 'name', '('].includes(peek());

  function sum() {
    let a = product();
    while (peek() === '+' || peek() === '-') a = { op: toks[p++].t, a, b: product() };
    return a;
  }
  function product() {
    let a = signed();
    while (peek() === '*' || peek() === '/') a = { op: toks[p++].t, a, b: signed() };
    return a;
  }
  function signed() {
    if (peek() === '-') {
      p += 1;
      return { op: 'neg', a: signed() };
    }
    if (peek() === '+') {
      p += 1;
      return signed();
    }
    return joined();
  }
  // 2π, 3(4), 2sin(30): written together, so it goes before ÷ (as on a Casio)
  function joined() {
    let a = power();
    while (isAtom()) a = { op: '*', a, b: power() };
    return a;
  }
  function power() {
    const a = postfix();
    if (peek() !== '^') return a;
    p += 1;
    let neg = 0;
    while (peek() === '-' || peek() === '+') neg += toks[p++].t === '-' ? 1 : 0;
    const b = power();
    return { op: '^', a, b: neg % 2 ? { op: 'neg', a: b } : b };
  }
  function postfix() {
    let a = atom();
    // ⌃ is a power written as a small raised number: 5²³ is (5²)³
    while (peek() === '!' || peek() === '%' || peek() === '⌃') {
      const op = toks[p++].t;
      a = op === '⌃' ? { op: '^', a, b: atom() } : { op, a };
    }
    return a;
  }
  function atom() {
    const t = toks[p];
    if (!t) fail('The sum is not finished');
    p += 1;
    if (t.t === 'num') return { op: 'num', v: c(t.v) };
    if (t.t === '(') {
      const a = sum();
      if (peek() === ')') p += 1;
      else if (p < toks.length) fail('A bracket is missing');
      return a;
    }
    if (t.t !== 'name') fail(t.t === ')' ? 'There is an extra )' : 'Check the sum: something is missing');
    if (t.v === 'i') return { op: 'num', v: c(0, 1) };
    if (t.v in CONSTS) return { op: 'num', v: c(CONSTS[t.v]) };
    if (VARS.includes(t.v) || t.v === 'Ans') return { op: 'var', v: t.v };
    // a function
    const [lo, hi] = FN[t.v] || LAZY[t.v];
    const args = [];
    if (peek() === '(') {
      p += 1;
      if (peek() !== ')' && p < toks.length) {
        args.push(sum());
        while (peek() === ',') {
          p += 1;
          args.push(sum());
        }
      }
      if (peek() === ')') p += 1;
      else if (p < toks.length) fail('A bracket is missing');
    } else if (lo === 1) args.push(power()); // sin30
    if (args.length < lo || args.length > hi) fail(lo === 0 ? `${t.v}() takes nothing inside` : `${t.v}( ) needs ${lo === hi ? lo : `${lo} or more`} value${hi > 1 ? 's, with commas' : ''}`);
    return { op: 'fn', v: t.v, args };
  }

  if (!toks.length) return null;
  let store = null;
  if (toks[1]?.t === '=' && VARS.includes(toks[0].v)) {
    store = toks[0].v;
    p = 2;
  }
  const tree = sum();
  if (p < toks.length) fail(toks[p].t === ')' ? 'There is an extra )' : 'Check the sum near "' + (toks[p].v ?? toks[p].t) + '"');
  return { tree, store };
}

/* ---------- working out ---------- */
export function run(n, env) {
  switch (n.op) {
    case 'num': return n.v;
    case 'var': return env.vars?.[n.v] ?? (n.v === 'x' || n.v === 'y' ? fail(`Give ${n.v} a value first`) : c(0));
    case '+': return add(run(n.a, env), run(n.b, env));
    case '-': return sub(run(n.a, env), run(n.b, env));
    case '*': return mul(run(n.a, env), run(n.b, env));
    case '/': return div(run(n.a, env), run(n.b, env));
    case '^': return pow(run(n.a, env), run(n.b, env));
    case 'neg': {
      const z = run(n.a, env);
      return c(-z.re, z.im ? -z.im : 0);
    }
    case '%': return div(run(n.a, env), c(100));
    case '!': return c(factorial(r(run(n.a, env), 'Factorial')));
    default:
  }
  if (FN[n.v]) return FN[n.v][2](...n.args.map((a) => run(a, env)), env);
  // calculus: angles inside are always in radians
  const inner = { ...env, angle: 'rad', vars: { ...env.vars } };
  const f = (x) => {
    inner.vars.x = c(x);
    return r(run(n.args[0], inner), 'The formula');
  };
  const lim = n.args.slice(1).map((a) => r(run(a, { ...env, angle: 'rad' }), 'A limit'));
  if (n.v === 'diff') return c(derivative(f, lim[0], lim[1] || 1));
  if (n.v === 'integ') return c(integrate(f, lim[0], lim[1]));
  if (n.v === 'solve') return c(solveNear(f, lim[0]));
  const [from, to] = lim;
  if (!Number.isInteger(from) || !Number.isInteger(to) || to - from > 100000) fail('Σ and Π need whole number limits (up to 100000 steps)');
  let out = n.v === 'sum' ? 0 : 1;
  for (let k = from; k <= to; k += 1) out = n.v === 'sum' ? out + f(k) : out * f(k);
  return c(out);
}

export function evaluate(src, env = {}) {
  const parsed = parse(src);
  if (!parsed) return null;
  const z = run(parsed.tree, { angle: 'deg', vars: {}, ...env });
  if (Number.isNaN(z.re) || Number.isNaN(z.im)) fail('No answer for this');
  if (!Number.isFinite(z.re) || !Number.isFinite(z.im)) fail('The answer is too big');
  return { ...z, store: parsed.store };
}

/** A formula in x as a plain function, for graphs and tables. Bad points give NaN. */
export function compile(src, env = {}) {
  const { tree } = parse(src) || fail('Type a formula in x');
  const e = { angle: 'rad', ...env, vars: { ...env.vars } };
  return (x) => {
    e.vars.x = c(x);
    try {
      const z = run(tree, e);
      return Math.abs(z.im) > 1e-9 ? NaN : z.re;
    } catch {
      return NaN;
    }
  };
}

/* ---------- calculus by numbers ---------- */
/** Slope of f at x (or the 2nd, 3rd derivative), refined with Richardson's method. */
export function derivative(f, x, order = 1) {
  if (order > 1) {
    if (order > 3 || !Number.isInteger(order)) fail('Derivatives work up to the 3rd');
    const h = order === 2 ? 1e-3 * Math.max(1, Math.abs(x)) : 1e-2 * Math.max(1, Math.abs(x));
    const d2 = (k) => (f(x + k) - 2 * f(x) + f(x - k)) / (k * k);
    const d3 = (k) => (f(x + 2 * k) - 2 * f(x + k) + 2 * f(x - k) - f(x - 2 * k)) / (2 * k ** 3);
    const g = order === 2 ? d2 : d3;
    return tidy((4 * g(h / 2) - g(h)) / 3, 1e-7);
  }
  let h = 0.05 * Math.max(1, Math.abs(x));
  let best = NaN;
  let err = Infinity;
  let prev = [];
  for (let i = 0; i < 9; i += 1, h /= 2) {
    const row = [(f(x + h) - f(x - h)) / (2 * h)];
    for (let j = 1; j <= i; j += 1) {
      row[j] = row[j - 1] + (row[j - 1] - prev[j - 1]) / (4 ** j - 1);
      const e = Math.max(Math.abs(row[j] - row[j - 1]), Math.abs(row[j] - prev[j - 1]));
      if (e < err) {
        err = e;
        best = row[j];
      }
    }
    prev = row;
  }
  if (!Number.isFinite(best) || err > 1e-3 * Math.max(1, Math.abs(best))) fail('No derivative at this point');
  return tidy(best, 1e-10);
}

const GK = [
  [0.991455371120812639206854697526329, 0.022935322010529224963732008058970, 0],
  [0.949107912342758524526189684047851, 0.063092092629978553290700663189204, 0.129484966168869693270611432679082],
  [0.864864423359769072789712788640926, 0.104790010322250183839876322541518, 0],
  [0.741531185599394439863864773280788, 0.140653259715525918745189590510238, 0.279705391489276667901467771423780],
  [0.586087235467691130294144091693013, 0.169004726639267902826583426598550, 0],
  [0.405845151377397166906606412076961, 0.190350578064785409913256402421014, 0.381830050505118944950369775488975],
  [0.207784955007898467600689403773245, 0.204432940075298892414161999234649, 0],
  [0, 0.209482141084727828012999174891714, 0.417959183673469387755102040816327],
];
/** Area under f from a to b (Gauss-Kronrod, splitting the worst part first). Limits may be infinite. */
export function integrate(f, a, b) {
  if (a === b) return 0;
  if (a > b) return -integrate(f, b, a);
  let g = f;
  let [lo, hi] = [a, b];
  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    if (a === -Infinity && b === Infinity) {
      g = (t) => (f(t / (1 - t * t)) * (1 + t * t)) / (1 - t * t) ** 2;
      [lo, hi] = [-1, 1];
    } else if (b === Infinity) {
      g = (t) => f(a + t / (1 - t)) / (1 - t) ** 2;
      [lo, hi] = [0, 1];
    } else {
      g = (t) => f(b - t / (1 - t)) / (1 - t) ** 2;
      [lo, hi] = [0, 1];
    }
  }
  const part = (l, h) => {
    const m = (l + h) / 2;
    const w = (h - l) / 2;
    let k = 0;
    let q = 0;
    GK.forEach(([x, wk, wg]) => {
      const s = x ? g(m - w * x) + g(m + w * x) : g(m);
      k += wk * s;
      q += wg * s;
    });
    return { l, h, v: k * w, e: Math.abs(k - q) * w };
  };
  const parts = [part(lo, hi)];
  for (let i = 0; i < 400; i += 1) {
    const total = parts.reduce((s, x) => s + x.v, 0);
    const err = parts.reduce((s, x) => s + x.e, 0);
    if (!Number.isFinite(total)) fail('This area has no answer: the formula breaks between the limits');
    if (err <= 1e-11 * Math.max(1, Math.abs(total))) return tidy(total, 1e-12);
    parts.sort((x, y) => x.e - y.e);
    const worst = parts.pop();
    const m = (worst.l + worst.h) / 2;
    if (m <= worst.l || m >= worst.h) {
      parts.push({ ...worst, e: 0 });
      continue;
    }
    parts.push(part(worst.l, m), part(m, worst.h));
  }
  const total = parts.reduce((s, x) => s + x.v, 0);
  const err = parts.reduce((s, x) => s + x.e, 0);
  if (err > 1e-6 * Math.max(1, Math.abs(total))) fail('This area does not settle to a number');
  return tidy(total, 1e-9);
}

/** x near the guess where f(x) = 0. */
export function solveNear(f, guess) {
  const safe = (x) => {
    try {
      return f(x);
    } catch {
      return NaN;
    }
  };
  const bisect = (l0, h0) => {
    let [l, h] = [l0, h0];
    let fl = safe(l);
    if (fl === 0) return l;
    for (let i = 0; i < 200; i += 1) {
      const m = (l + h) / 2;
      const fm = safe(m);
      if (fm === 0 || m === l || m === h) return m;
      if (fl * fm < 0) h = m;
      else [l, fl] = [m, fm];
    }
    return (l + h) / 2;
  };
  const good = (x) => Number.isFinite(x) && Math.abs(safe(x)) < 1e-8 * Math.max(1, Math.abs(x));
  // a change of sign close to the guess, looking further and further
  for (let k = 0, w = 0.05 * Math.max(1, Math.abs(guess)); k < 60; k += 1, w *= 1.25) {
    for (const [l, h] of [[guess - w, guess - w / 1.25], [guess + w / 1.25, guess + w], [guess - w, guess + w]]) {
      if (safe(l) * safe(h) <= 0) {
        const x = bisect(l, h);
        if (good(x)) return tidy(x, 1e-13);
      }
    }
  }
  // no change of sign (x² = 0): Newton
  let x = guess;
  for (let i = 0; i < 100; i += 1) {
    const h = 1e-6 * Math.max(1, Math.abs(x));
    const d = (safe(x + h) - safe(x - h)) / (2 * h);
    const step = safe(x) / d;
    if (!Number.isFinite(step)) break;
    x -= step;
    if (Math.abs(step) < 1e-12) break;
  }
  if (good(x)) return tidy(x, 1e-5);
  return fail('No real answer found near this guess');
}

/** Removes the dust a computer leaves: 2.9999999999997 -> 3. */
export const tidy = (x, tol = TINY) => {
  const n = Math.round(x);
  return Math.abs(x - n) <= tol * Math.max(1, Math.abs(x)) ? n + 0 : x;
};

/* ---------- writing the answer ---------- */
const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
const sup = (n) => String(n).split('').map((d) => SUP[d]).join('');
const trim = (s) => (s.includes('.') ? s.replace(/\.?0+$/, '') : s);

/** format: 'norm' | 'sci' | 'eng' | 'fix0'..'fix9' */
export function fmt(x, format = 'norm') {
  if (!Number.isFinite(x)) return Number.isNaN(x) ? 'not defined' : x > 0 ? '∞' : '-∞';
  if (x === 0) return format.startsWith('fix') ? (0).toFixed(Number(format[3])) : '0';
  const a = Math.abs(x);
  if (format.startsWith('fix') && a < 1e15) return x.toFixed(Number(format[3]));
  if (format === 'eng' || format === 'sci') {
    const [m, e] = x.toExponential(11).split('e');
    const ex = Number(e);
    const shift = format === 'eng' ? ((ex % 3) + 3) % 3 : 0;
    return `${trim((Number(m) * 10 ** shift).toFixed(11 - shift))}×10${sup(ex - shift)}`;
  }
  if (format === 'casio') { // the screen of a real one: 10 digits, a power of ten from 10¹⁰ up and below 0.01
    const r = Number(x.toPrecision(10));
    if (Math.abs(r) >= 1e10 || Math.abs(r) < 0.01) {
      const [m, e] = r.toExponential(9).split('e');
      return `${trim(m)}×10${sup(Number(e))}`;
    }
    return String(r);
  }
  if (a >= 1e15 || a < 1e-9) {
    const [m, e] = x.toExponential(11).split('e');
    return `${trim(m)}×10${sup(Number(e))}`;
  }
  if (Number.isInteger(x)) return String(x);
  return trim(String(Number(x.toPrecision(12))).includes('e') ? x.toFixed(20) : String(Number(x.toPrecision(12))));
}

/** The dust of cos(90°)-like parts is dropped before writing. */
export function clean(z) {
  const m = abs(z);
  return c(Math.abs(z.re) < 1e-14 * m ? 0 : z.re, Math.abs(z.im) < 1e-14 * m ? 0 : z.im);
}
export function show(z0, format = 'norm') {
  const z = clean(z0);
  if (z.im === 0) return fmt(z.re, format);
  const im = Math.abs(z.im) === 1 && !format.startsWith('fix') ? 'i' : `${fmt(Math.abs(z.im), format)}i`;
  if (z.re === 0) return (z.im < 0 ? '-' : '') + im;
  return `${fmt(z.re, format)} ${z.im < 0 ? '-' : '+'} ${im}`;
}

export function toDms(x) {
  const s = x < 0 ? '-' : '';
  let sec = Math.round(Math.abs(x) * 3600 * 1000) / 1000;
  const d = Math.floor(sec / 3600);
  sec -= d * 3600;
  const m = Math.floor(sec / 60);
  return `${s}${d}°${m}′${trim((sec - m * 60).toFixed(3))}″`;
}

/** √2/2 or 3π/4 when the answer is really one of those. */
export function exactForm(x) {
  if (!x || Number.isInteger(x) || Math.abs(x) > 1e5 || toFraction(x, 999)) return null;
  const s = x < 0 ? '-' : '';
  const join = (n, d, sym) => `${s}${n === 1 ? '' : n}${sym}${d === 1 ? '' : `/${d}`}`;
  const pi = toFraction(Math.abs(x) / Math.PI, 360, 1e-12);
  if (pi) return join(pi[0], pi[1], 'π');
  const sq = toFraction(x * x, 999, 1e-12);
  if (!sq) return null;
  // √(p/q) = √(pq)/q, with the square part taken out
  let inside = sq[0] * sq[1];
  let out = 1;
  for (let k = 2; k * k <= inside; k += 1) while (inside % (k * k) === 0) [inside, out] = [inside / (k * k), out * k];
  const g = gcd(out, sq[1]);
  return inside > 9999 ? null : join(out / g, sq[1] / g, `√${inside}`);
}

export function primeFactors(n0) {
  let n = Math.abs(n0);
  if (!Number.isInteger(n) || n < 2 || n > 1e12) return null;
  const out = [];
  for (let p = 2; p * p <= n; p += p === 2 ? 1 : 2) {
    let k = 0;
    while (n % p === 0) {
      n /= p;
      k += 1;
    }
    if (k) out.push(k > 1 ? `${p}${sup(k)}` : `${p}`);
  }
  if (n > 1) out.push(`${n}`);
  return out.join(' × ');
}

/** Every other way to write the answer: [name, text]. */
export function otherForms(z0, angle = 'deg') {
  const z = clean(z0);
  if (!Number.isFinite(z.re) || !Number.isFinite(z.im)) return [];
  if (z.im !== 0) return [['Polar', `${fmt(abs(z))} ∠ ${fmt(fromRad(Math.atan2(z.im, z.re), angle))}${angle === 'deg' ? '°' : angle === 'rad' ? ' rad' : ' grad'}`]];
  const x = z.re;
  const out = [];
  if ((Math.abs(x) < 0.01 && Math.abs(x) >= 1e-9) || (Math.abs(x) >= 1e10 && Math.abs(x) < 1e15)) out.push(['Decimal', fmt(x)]); // the screen shows a power of ten
  const f = toFraction(x);
  if (f && f[1] > 1) {
    out.push(['Fraction', `${f[0]}/${f[1]}`]);
    if (Math.abs(f[0]) > f[1]) out.push(['Mixed', `${Math.trunc(x)} ${Math.abs(f[0]) % f[1]}/${f[1]}`]);
  }
  const ex = exactForm(x);
  if (ex) out.push(['Exact', ex]);
  const pf = primeFactors(x);
  if (pf && /[ ⁰-⁹²³]/.test(pf)) out.push(['Factors', pf]);
  if (x) out.push(['Sci', fmt(x, 'sci')], ['Eng', fmt(x, 'eng')]);
  if (!Number.isInteger(x) && Math.abs(x) < 1e6) out.push(['Deg min sec', toDms(x)]);
  return out;
}
