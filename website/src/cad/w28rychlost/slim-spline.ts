/**
 * VE28-10: zjednodušení spline křivky se zadanou odchylkou.
 *
 * Průnik volné plochy s kuželem nebo válcem zapíše jádro jako křivku o stovkách úseků (skříň motoru: 1 550 řídicích bodů na
 * jedné hraně, 340 000 bodů na celém dílu, STEP 29,6 MB). Tentýž tvar popíše spline 5. stupně s desítkami bodů. Prokládá se
 * nejmenšími čtverci podle délky oblouku (původní parametr běží trhaně), a to křivka v prostoru i její obrazy na plochách najednou
 * – ve stejných bodech a se stejnými uzly, takže zůstanou spolu. Koncové body jsou přesné. Ve spojích profilu plochy (skok křivosti)
 * dostane křivka trojný uzel, jinak by se k nim dělilo donekonečna. Úsek, který dovolenou odchylku nesplní, se rozpůlí. Když úspora nevyjde, vrací `null` a platí původní křivka.
 */
export type Spline = { deg: number; /** počet souřadnic bodu */ dim: number; /** řídicí body za sebou */ poles: Float64Array; /** uzly s opakováním */ knots: Float64Array };

const DEG = 5;
/** vzorků na úsek původní křivky (u krátkých zápisů víc, ať se dá dělit i dlouhý úsek) */
const dense = (spans: number) => Math.min(48, Math.max(8, Math.ceil(3000 / spans)));
/** kolikrát se vzorky zhustí, když u ostrého zaoblení nestačí (nos lopatky: úsek 0,4 mm z hrany 250 mm) */
const FINER = 4;
/** nejvíc kol zhušťování */
const TRIES = 12;
/** nejméně vzorků na úsek nové křivky */
const LEAST = 6;
/** opakování uzlu ve spoji profilu: 5. stupeň tam zůstane hladký do křivosti */
const JOIN = 3;

/** Spline z čísel zápisu BREP („7 racionální uzavřená stupeň bodů uzlů body… uzel opakování…“); uzavřená se rozvine na běžnou. */
export function readSpline(v: readonly number[], dim: number): Spline | null {
  const [, rational, closed, deg, n, nk] = v;
  if (rational || v.length < 6 + n * dim + 2 * nk || v.some((x) => !Number.isFinite(x))) return null;
  const poles = v.slice(6, 6 + n * dim);
  const knots: number[] = [];
  for (let i = 0, at = 6 + n * dim; i < nk; i++) for (let j = 0; j < v[at + 2 * i + 1]; j++) knots.push(v[at + 2 * i]);
  if (!closed) return knots.length === n + deg + 1 ? { deg, dim, poles: Float64Array.from(poles), knots: Float64Array.from(knots) } : null;
  const at = 6 + n * dim;
  const [first, last] = [v[at + 1], v[at + 2 * nk - 1]];
  const T = v[at + 2 * nk - 2] - v[at];
  const ring = knots.slice(0, knots.length - last);
  if (ring.length !== n || !(T > 0)) return null;
  // první uzel končí v rozvinutí na místě deg, dál se uzly i body opakují po obvodu
  const knot = (i: number) => ring[((i % n) + n) % n] + Math.floor(i / n) * T;
  for (let i = 0; i < deg * dim; i++) poles.push(poles[i % (n * dim)]);
  return { deg, dim, poles: Float64Array.from(poles), knots: Float64Array.from({ length: n + 2 * deg + 1 }, (_, i) => knot(i - deg + first - 1)) };
}

function spanOf(U: ArrayLike<number>, deg: number, n: number, t: number): number {
  if (t >= U[n]) {
    let i = n - 1;
    while (i > deg && U[i] >= U[n]) i--;
    return i;
  }
  let [lo, hi] = [deg, n];
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (t < U[m]) hi = m;
    else lo = m;
  }
  return lo;
}

/** nenulové bázové funkce v `t` (Cox–de Boor) */
function basis(U: ArrayLike<number>, deg: number, i: number, t: number, N: Float64Array, L: Float64Array, R: Float64Array): void {
  N[0] = 1;
  for (let j = 1; j <= deg; j++) {
    L[j] = t - U[i + 1 - j];
    R[j] = U[i + j] - t;
    let s = 0;
    for (let k = 0; k < j; k++) {
      const q = N[k] / (R[k + 1] + L[j - k]);
      N[k] = s + R[k + 1] * q;
      s = L[j - k] * q;
    }
    N[j] = s;
  }
}

/** vyhodnocení křivky; pracovní pole drží uzávěr */
export function evaluator(c: Spline): (t: number, out: Float64Array) => void {
  const n = c.poles.length / c.dim;
  const [N, L, R] = [0, 1, 2].map(() => new Float64Array(c.deg + 1));
  return (t, out) => {
    const i = spanOf(c.knots, c.deg, n, t);
    basis(c.knots, c.deg, i, t, N, L, R);
    for (let d = 0; d < c.dim; d++) {
      let s = 0;
      for (let k = 0; k <= c.deg; k++) s += N[k] * c.poles[(i - c.deg + k) * c.dim + d];
      out[d] = s;
    }
  };
}

/** Gaussova kvadratura (5 bodů) na intervalu 0–1 */
const GX = [0.04691007703066802, 0.23076534494715845, 0.5, 0.7692346550528415, 0.953089922969332];
const GW = [0.11846344252809454, 0.23931433524968324, 0.28444444444444444, 0.23931433524968324, 0.11846344252809454];

/** rychlost křivky (velikost derivace) v mezích jednoho úseku – z derivovaných řídicích bodů */
function speed(c: Spline): (t: number, i: number) => number {
  const m = c.poles.length / c.dim - 1;
  const D = new Float64Array(m * c.dim);
  for (let i = 0; i < m; i++) {
    const h = c.knots[i + c.deg + 1] - c.knots[i + 1];
    for (let d = 0; d < c.dim; d++) D[i * c.dim + d] = h > 0 ? (c.deg * (c.poles[(i + 1) * c.dim + d] - c.poles[i * c.dim + d])) / h : 0;
  }
  const U = c.knots.subarray(1, c.knots.length - 1);
  const [N, L, R] = [0, 1, 2].map(() => new Float64Array(c.deg));
  return (t, i) => {
    basis(U, c.deg - 1, i - 1, t, N, L, R);
    let q = 0;
    for (let d = 0; d < c.dim; d++) {
      let s = 0;
      for (let k = 0; k < c.deg; k++) s += N[k] * D[(i - c.deg + k) * c.dim + d];
      q += s * s;
    }
    return Math.sqrt(q);
  };
}

/** úsek parametru původní křivky, kde vzorky nestačily */
type Range = readonly [number, number];

/** vzorky: parametr původní křivky `t` a délka oblouku `s` */
function samples(c: Spline, a: number, b: number, joins: readonly number[], sparse: readonly Range[][]): { t: number[]; s: number[]; /** délky oblouku ve spojích */ at: number[] } {
  const v = speed(c);
  const n = c.poles.length / c.dim;
  const t = [a], s = [0], at: number[] = [];
  const tiny = 1e-9 * (b - a);
  const marks = [...new Set([a, b, ...c.knots.slice(c.deg, n + 1), ...joins].filter((x) => x >= a && x <= b))].sort((x, y) => x - y);
  const join = new Set(joins);
  const DENSE = dense(marks.length);
  for (let m = 0, u = a; m < marks.length; m++) {
    const w = marks[m];
    if (!(w - u > tiny)) {
      // spoj těsně u uzlu nebo konce: patří k nejbližšímu vzorku
      if (join.has(w) && s[s.length - 1] > 0) at.push(s[s.length - 1]);
      continue;
    }
    const i = spanOf(c.knots, c.deg, n, (u + w) / 2);
    const m1 = DENSE * FINER ** sparse.filter((x) => x.some(([p, q]) => p < w - tiny && q > u + tiny)).length;
    for (let k = 1; k <= m1; k++) {
      const [x, h] = [u + ((w - u) * (k - 1)) / m1, (w - u) / m1];
      let q = 0;
      for (let g = 0; g < 5; g++) q += GW[g] * v(x + h * GX[g], i);
      t.push(k === m1 ? w : x + h);
      s.push(s[s.length - 1] + q * h);
    }
    if (join.has(w) && w < b - tiny) at.push(s[s.length - 1]);
    u = w;
  }
  t[t.length - 1] = b;
  return { t, s, at: [...new Set(at)] };
}

/** proložení vzorků při daných mezích úseků; koncové body přesně */
function fit(s: readonly number[], V: Float64Array, dim: number, cuts: readonly number[], joins: ReadonlySet<number>): Spline | null {
  const spans = cuts.length - 1;
  const inner: number[] = [];
  for (let i = 1; i < spans; i++) for (let k = joins.has(cuts[i]) ? JOIN : 1; k > 0; k--) inner.push(cuts[i]);
  const n = inner.length + DEG + 1;
  const U = new Float64Array(n + DEG + 1);
  U.fill(cuts[0], 0, DEG + 1);
  U.set(inner, DEG + 1);
  U.fill(cuts[spans], n);
  const W = DEG + 1;
  // pásová soustava: A[i][i+j], j = 0..DEG
  const A = new Float64Array(n * W);
  const B = new Float64Array(n * dim);
  const [N, L, R] = [0, 1, 2].map(() => new Float64Array(W));
  for (let q = 0, i = 0; q < s.length; q++) {
    while (i + DEG + 1 < n && s[q] >= U[i + DEG + 1]) i++;
    basis(U, DEG, i + DEG, s[q], N, L, R);
    for (let a = 0; a < W; a++) {
      for (let b = a; b < W; b++) A[(i + a) * W + b - a] += N[a] * N[b];
      for (let d = 0; d < dim; d++) B[(i + a) * dim + d] += N[a] * V[q * dim + d];
    }
  }
  const P = new Float64Array(n * dim);
  // pevné konce: známé hodnoty na pravou stranu
  for (const [e, q] of [[0, 0], [n - 1, s.length - 1]]) {
    for (let j = 1; j < W; j++) {
      const i = e === 0 ? j : e - j;
      const at = e === 0 ? j : i * W + j;
      for (let d = 0; d < dim; d++) B[i * dim + d] -= A[at] * V[q * dim + d];
      A[at] = 0;
    }
    A[e * W] = 1;
    for (let d = 0; d < dim; d++) B[e * dim + d] = V[q * dim + d];
  }
  // Choleského rozklad pásu
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < W && i + j < n; j++) {
      let s = A[i * W + j];
      for (let k = 1; k + j < W && k <= i; k++) s -= A[(i - k) * W + k] * A[(i - k) * W + k + j];
      if (j === 0) {
        if (!(s > 1e-14)) return null;
        A[i * W] = Math.sqrt(s);
      } else A[i * W + j] = s / A[i * W];
    }
  }
  for (let d = 0; d < dim; d++) {
    for (let i = 0; i < n; i++) {
      let s = B[i * dim + d];
      for (let k = 1; k < W && k <= i; k++) s -= A[(i - k) * W + k] * P[(i - k) * dim + d];
      P[i * dim + d] = s / A[i * W];
    }
    for (let i = n - 1; i >= 0; i--) {
      let s = P[i * dim + d];
      for (let k = 1; k < W && i + k < n; k++) s -= A[i * W + k] * P[(i + k) * dim + d];
      P[i * dim + d] = s / A[i * W];
    }
  }
  return { deg: DEG, dim, poles: P, knots: U };
}

/** dílek uprostřed úseku zaokrouhlený na setiny jeho délky (uzly se do souboru píší ke každé křivce hrany znovu) */
function middle(a: number, b: number): number {
  const m = (a + b) / 2;
  const digits = 2 - Math.floor(Math.log10(b - a));
  return digits < 0 || digits > 12 ? m : +m.toFixed(digits);
}

/** skupina souřadnic se společnou odchylkou (bod v prostoru, bod na ploše): násobky podle os, délka vektoru nejvýš 1 */
export type Weight = readonly number[];

/**
 * Jedna hrana: `c` = křivka v prostoru, `on` = její obrazy na plochách (stejný parametr, rozsah `a`–`b`). `scale[0]` patří `c`,
 * další položky obrazům: násobky souřadnic, po nichž je dovolená odchylka 1. `joinsAt` = parametry, kde hrana přechází spoj profilu;
 * `polish` dotáhne vzorek (všechny souřadnice za sebou) na přesný průnik ploch a vrátí jeho tečnu. Vrátí křivky ve stejném pořadí s parametrem
 * 0–`length` (délka oblouku), nebo `null`, když nevyjde aspoň poloviční počet bodů.
 */
export function slimEdge(c: Spline, on: readonly Spline[], a: number, b: number, scale: readonly Weight[], joinsAt: readonly number[] = [], polish?: (row: Float64Array) => readonly number[] | null): { curves: Spline[]; length: number } | null {
  const start: Start = { sparse: [], cuts: [] };
  for (let i = 0; i < TRIES; i++) {
    const got = trySlim(c, on, a, b, scale, joinsAt, polish, start);
    if (got !== "sparse") return got;
  }
  return null;
}

/** odkud pokus začíná: kde vzorky zhustit a kde už minulý pokus křivku rozdělil (dílky podle délky oblouku) */
type Start = { sparse: Range[][]; cuts: number[] };

/** jeden pokus; `sparse` = někde došly vzorky, s hustšími (`start`) to ještě může vyjít */
function trySlim(c: Spline, on: readonly Spline[], a: number, b: number, scale: readonly Weight[], joinsAt: readonly number[], polish: ((row: Float64Array) => readonly number[] | null) | undefined, start: Start): { curves: Spline[]; length: number } | "sparse" | null {
  const all = [c, ...on];
  // aspoň polovina bodů ze všech zápisů hrany dohromady: křivka z jádra bývá krátká, ale její obrazy na plochách mají stovky bodů
  const max = Math.floor(all.reduce((q, x) => q + x.poles.length / x.dim, 0) / all.length / 2) - DEG;
  if (max < 1 || !(b > a)) return null;
  const { t, s, at: joined } = samples(c, a, b, joinsAt, start.sparse);
  if (!(s[s.length - 1] > 0)) return null;
  const dim = all.reduce((q, x) => q + x.dim, 0);
  const V = new Float64Array(t.length * dim);
  let off = 0;
  for (const x of all) {
    const at = evaluator(x);
    const p = new Float64Array(x.dim);
    for (let i = 0; i < t.length; i++) {
      at(t[i], p);
      V.set(p, i * dim + off);
    }
    off += x.dim;
  }
  if (polish) {
    const on = joined.map((x) => s.indexOf(x));
    const moved = V.slice();
    const T: (readonly number[])[] = [];
    for (let i = 0; i < t.length; i++) {
      const d = polish(moved.subarray(i * dim, (i + 1) * dim));
      if (!d) return null;
      T.push(d);
    }
    V.set(moved);
    // délka oblouku znovu z přesných bodů: tětiva opravená o úhel tečen
    for (let i = 1; i < t.length; i++) {
      const [p, q] = [(i - 1) * dim, i * dim];
      const chord = Math.hypot(V[q] - V[p], V[q + 1] - V[p + 1], V[q + 2] - V[p + 2]);
      const [u, w] = [T[i - 1], T[i]];
      const turn = Math.atan2(Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]), u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) / 2;
      s[i] = s[i - 1] + chord * (turn > 1e-6 ? turn / Math.sin(turn) : 1);
      if (!(s[i] > s[i - 1])) return null;
    }
    joined.splice(0, joined.length, ...on.map((i) => s[i]));
  }
  const joins = new Set(joined);
  const length = s[s.length - 1];
  const fixed = [0, ...[...joins].filter((x) => x < length).sort((x, y) => x - y), length];
  let cuts = [...fixed, ...start.cuts.filter((x) => fixed.every((y) => Math.abs(x - y) > 1e-6 * length))].sort((x, y) => x - y);
  if (cuts.length + (JOIN - 1) * joins.size > max) return null;
  const q = new Float64Array(dim);
  for (;;) {
    const out = fit(s, V, dim, cuts, joins);
    if (!out) return null;
    const near = evaluator(out);
    const next = [0];
    const thin: Range[] = [];
    let i = 0;
    for (let k = 0; k + 1 < cuts.length; k++) {
      const from = i;
      let bad = false;
      for (; i < s.length && (s[i] < cuts[k + 1] || k + 2 === cuts.length); i++) {
        if (bad) continue;
        near(s[i], q);
        let o = 0;
        for (const w of scale) {
          let e = 0;
          for (let d = 0; d < w.length; d++) e += ((V[i * dim + o + d] - q[o + d]) * w[d]) ** 2;
          o += w.length;
          if (!(e <= 1)) bad = true;
        }
      }
      if (bad) {
        if (i - from < 2 * LEAST) thin.push([t[Math.max(0, from - 1)], t[Math.min(i, t.length - 1)]]);
        next.push(middle(cuts[k], cuts[k + 1]));
      }
      next.push(cuts[k + 1]);
    }
    if (thin.length) {
      start.sparse.push(thin);
      start.cuts = cuts;
      return "sparse";
    }
    if (next.length === cuts.length) {
      off = 0;
      const n = out.poles.length / dim;
      const curves = all.map((x) => {
        const poles = new Float64Array(n * x.dim);
        for (let p = 0; p < n; p++) for (let d = 0; d < x.dim; d++) poles[p * x.dim + d] = out.poles[p * dim + off + d];
        off += x.dim;
        return { deg: DEG, dim: x.dim, poles, knots: out.knots };
      });
      return { curves, length };
    }
    if (next.length + (JOIN - 1) * joins.size > max) return null;
    cuts = next;
  }
}
