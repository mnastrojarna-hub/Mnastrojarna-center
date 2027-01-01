/** Vlna 28, LT28-04 – rozklad LU s výběrem hlavního prvku a vyvážením řádků; komplexní soustava jako reálná dvojnásobná. */
export class Singular extends Error {
  constructor(readonly col: number) {
    super("singular");
  }
}
export type Lu = { n: number; a: Float64Array; p: Int32Array; s: Float64Array };

/** rozloží matici (po řádcích); původní pole nemění */
export function factorize(src: Float64Array, n: number): Lu {
  const a = Float64Array.from(src);
  const p = new Int32Array(n);
  const s = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let m = 0;
    for (let j = 0; j < n; j++) m = Math.max(m, Math.abs(a[i * n + j]));
    if (!(m > 0) || !Number.isFinite(m)) throw new Singular(i);
    s[i] = 1 / m;
    for (let j = 0; j < n; j++) a[i * n + j] *= s[i];
    p[i] = i;
  }
  for (let k = 0; k < n; k++) {
    let [best, at] = [0, k];
    for (let i = k; i < n; i++) if (Math.abs(a[i * n + k]) > best) [best, at] = [Math.abs(a[i * n + k]), i];
    if (!(best > 1e-15)) throw new Singular(k);
    if (at !== k) {
      for (let j = 0; j < n; j++) [a[k * n + j], a[at * n + j]] = [a[at * n + j], a[k * n + j]];
      [p[k], p[at]] = [p[at], p[k]];
    }
    const d = 1 / a[k * n + k];
    for (let i = k + 1; i < n; i++) {
      const f = a[i * n + k] * d;
      if (!f) continue;
      a[i * n + k] = f;
      for (let j = k + 1; j < n; j++) a[i * n + j] -= f * a[k * n + j];
    }
  }
  return { n, a, p, s };
}
export function solveLu(q: Lu, b: Float64Array): Float64Array {
  const { n, a, p, s } = q;
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let v = b[p[i]] * s[p[i]];
    for (let j = 0; j < i; j++) v -= a[i * n + j] * x[j];
    x[i] = v;
  }
  for (let i = n - 1; i >= 0; i--) {
    let v = x[i];
    for (let j = i + 1; j < n; j++) v -= a[i * n + j] * x[j];
    x[i] = v / a[i * n + i];
  }
  return x;
}
/** (Gr + j·Gi)·x = br + j·bi */
export function solveComplex(Gr: Float64Array, Gi: Float64Array, br: Float64Array, bi: Float64Array, n: number): { re: Float64Array; im: Float64Array } {
  const m = 2 * n;
  const a = new Float64Array(m * m);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      a[i * m + j] = a[(i + n) * m + j + n] = Gr[i * n + j];
      a[i * m + j + n] = -Gi[i * n + j];
      a[(i + n) * m + j] = Gi[i * n + j];
    }
  const b = new Float64Array(m);
  b.set(br);
  b.set(bi, n);
  try {
    const x = solveLu(factorize(a, m), b);
    return { re: x.slice(0, n), im: x.slice(n) };
  } catch (e) {
    throw e instanceof Singular ? new Singular(e.col % n) : e;
  }
}
