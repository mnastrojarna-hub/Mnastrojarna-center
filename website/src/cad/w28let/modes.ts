/**
 * Vlna 28, LT28-09 – linearizace kolem vyváženého letu a vlastní kmity: krátkoperiodické, fugoid, klonění, holandský krok, spirála.
 * Stavy v osách letadla: u, v, w, p, q, r, φ, θ a výška (hustota vzduchu se s ní mění); kurz a poloha na pohyb nemají vliv.
 */
import { INPUTS, type Inputs } from "./body";
import { quat } from "./body";
import type { Trim } from "./trim";

export const STATES = ["u", "v", "w", "p", "q", "r", "phi", "theta", "h"] as const;
export type Linear = { A: number[][]; B: number[][]; /** vstupy ve sloupcích B */ inputs: readonly ("e" | "a" | "r" | "thrust")[]; x0: number[] };

/** derivace stavů v osách letadla při daném stavu a řízení */
function slope(t: Trim, x: readonly number[], u: Inputs, share: number): number[] {
  const { body } = t;
  const y = Float64Array.from(t.y);
  const psi0 = Math.atan2(2 * (t.y[6] * t.y[9] + t.y[7] * t.y[8]), 1 - 2 * (t.y[8] ** 2 + t.y[9] ** 2));
  y.set(quat(x[6], x[7], psi0), 6);
  const s = (a: number) => [Math.sin(a), Math.cos(a)];
  const [[sf, cf], [st, ct], [sp, cp]] = [s(x[6]), s(x[7]), s(psi0)];
  const R = [ct * cp, sf * st * cp - cf * sp, cf * st * cp + sf * sp, ct * sp, sf * st * sp + cf * cp, cf * st * sp - sf * cp, -st, sf * ct, cf * ct];
  for (let i = 0; i < 3; i++) y[3 + i] = R[3 * i] * x[0] + R[3 * i + 1] * x[1] + R[3 * i + 2] * x[2];
  y[2] = -x[8];
  for (let i = 0; i < 3; i++) y[10 + i] = x[3 + i];
  for (let i = 0; i < body.p.engines.length; i++) y[13 + i] = t.y[13 + i] * share;
  body.run(0, y, u);
  const { acc, wd } = body;
  const a = [0, 1, 2].map((i) => R[i] * acc[0] + R[3 + i] * acc[1] + R[6 + i] * acc[2]);
  const [U, V, W, p, q, r] = x;
  const fd = p + (q * sf + r * cf) * (st / ct);
  return [a[0] - (q * W - r * V), a[1] - (r * U - p * W), a[2] - (p * V - q * U), wd[0], wd[1], wd[2], fd, q * cf - r * sf, -y[5]];
}
/** `still` = bez změny hustoty s výškou (učebnicový tvar) */
export function linearize(t: Trim, o: { still?: boolean } = {}): Linear {
  const b = t.body;
  // bez větru: linearizuje se pohyb vůči vzduchu
  const env = b.env;
  b.env = { ...env, wind: { n: 0, e: 0, gusts: [] } };
  const { phi, th } = t.tell;
  b.run(0, t.y, t.u);
  const x0 = [b.vb[0], b.vb[1], b.vb[2], t.y[10], t.y[11], t.y[12], phi, th, 0];
  const n = o.still ? 8 : 9;
  const H = [1e-3 * t.V, 1e-3 * t.V, 1e-3 * t.V, 1e-4, 1e-4, 1e-4, 1e-4, 1e-4, 1];
  const col = (f: (s: number) => number[], h: number) => {
    const [p, m, pp, mm] = [f(h), f(-h), f(2 * h), f(-2 * h)];
    return p.map((_, i) => (8 * (p[i] - m[i]) - (pp[i] - mm[i])) / (12 * h));
  };
  const A = Array.from({ length: n }, () => Array<number>(n).fill(0));
  for (let j = 0; j < n; j++) col((h) => slope(t, x0.map((v, i) => (i === j ? v + h : v)), t.u, 1), H[j]).forEach((v, i) => i < n && (A[i][j] = v));
  const inputs = ["e", "a", "r", "thrust"] as const;
  const B = Array.from({ length: n }, () => Array<number>(4).fill(0));
  inputs.forEach((k, j) => {
    const f = (h: number) => (k === "thrust" ? slope(t, x0, t.u, 1 + h) : slope(t, x0, { ...t.u, [k]: t.u[k] + h }, 1));
    col(f, 1e-4).forEach((v, i) => i < n && (B[i][j] = v));
  });
  b.env = env;
  b.run(0, t.y, t.u);
  return { A, B, inputs, x0: x0.slice(0, n) };
}
void INPUTS;

export type Cx = { re: number; im: number };
const mul = (a: Cx, b: Cx): Cx => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re });
const sub = (a: Cx, b: Cx): Cx => ({ re: a.re - b.re, im: a.im - b.im });
const abs = (a: Cx) => Math.hypot(a.re, a.im);
const over = (a: Cx, b: Cx): Cx => {
  const d = b.re * b.re + b.im * b.im;
  return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
};
const root = (a: Cx): Cx => {
  const r = Math.sqrt(abs(a));
  const f = Math.atan2(a.im, a.re) / 2;
  return { re: r * Math.cos(f), im: r * Math.sin(f) };
};
/** vlastní čísla malé matice: QR s posunem na Hessenbergově tvaru v komplexním oboru */
export function eigenvalues(M: readonly (readonly number[])[]): Cx[] {
  const n = M.length;
  const a: Cx[][] = M.map((r) => r.map((v) => ({ re: v, im: 0 })));
  for (let k = 1; k < n - 1; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (abs(a[i][k - 1]) > abs(a[p][k - 1])) p = i;
    if (!abs(a[p][k - 1])) continue;
    if (p !== k) {
      [a[p], a[k]] = [a[k], a[p]];
      for (const r of a) [r[p], r[k]] = [r[k], r[p]];
    }
    for (let i = k + 1; i < n; i++) {
      const m = over(a[i][k - 1], a[k][k - 1]);
      if (!abs(m)) continue;
      for (let j = 0; j < n; j++) a[i][j] = sub(a[i][j], mul(m, a[k][j]));
      for (let j = 0; j < n; j++) {
        const v = mul(a[j][i], m);
        a[j][k] = { re: a[j][k].re + v.re, im: a[j][k].im + v.im };
      }
    }
  }
  const out: Cx[] = [];
  let hi = n - 1;
  for (let it = 0; hi >= 0; it++) {
    let l = hi;
    while (l > 0 && abs(a[l][l - 1]) > 1e-15 * (abs(a[l][l]) + abs(a[l - 1][l - 1]))) l--;
    if (l === hi) {
      out.push(a[hi][hi]);
      hi--;
      it = 0;
      continue;
    }
    if (it > 300) throw new Error("eigenvalues: no convergence");
    // Wilkinsonův posun
    const [p, q, r, s] = [a[hi - 1][hi - 1], a[hi - 1][hi], a[hi][hi - 1], a[hi][hi]];
    const half = { re: (p.re - s.re) / 2, im: (p.im - s.im) / 2 };
    const qr = mul(q, r);
    const hh = mul(half, half);
    const d = root({ re: hh.re + qr.re, im: hh.im + qr.im });
    const mid = { re: (p.re + s.re) / 2, im: (p.im + s.im) / 2 };
    const [e1, e2] = [{ re: mid.re + d.re, im: mid.im + d.im }, sub(mid, d)];
    let mu = abs(sub(e1, s)) < abs(sub(e2, s)) ? e1 : e2;
    if (it % 11 === 10) mu = { re: abs(r) + abs(s), im: 0.3 * abs(r) };
    for (let i = l; i <= hi; i++) a[i][i] = sub(a[i][i], mu);
    const rots: [Cx, Cx][] = [];
    for (let k = l; k < hi; k++) {
      const len = Math.hypot(abs(a[k][k]), abs(a[k + 1][k])) || 1;
      const c = { re: a[k][k].re / len, im: a[k][k].im / len };
      const z = { re: a[k + 1][k].re / len, im: a[k + 1][k].im / len };
      rots.push([c, z]);
      const [cc, zc] = [{ re: c.re, im: -c.im }, { re: z.re, im: -z.im }];
      for (let j = k; j < n; j++) {
        const [x, y] = [a[k][j], a[k + 1][j]];
        const [x1, x2] = [mul(cc, x), mul(zc, y)];
        a[k][j] = { re: x1.re + x2.re, im: x1.im + x2.im };
        a[k + 1][j] = sub(mul(c, y), mul(z, x));
      }
    }
    rots.forEach(([c, z], m) => {
      const k = l + m;
      const [cc, zc] = [{ re: c.re, im: -c.im }, { re: z.re, im: -z.im }];
      for (let i = 0; i <= Math.min(hi, k + 2); i++) {
        const [x, y] = [a[i][k], a[i][k + 1]];
        const [x1, x2] = [mul(x, c), mul(y, z)];
        a[i][k] = { re: x1.re + x2.re, im: x1.im + x2.im };
        a[i][k + 1] = sub(mul(y, cc), mul(x, zc));
      }
    });
    for (let i = l; i <= hi; i++) a[i][i] = { re: a[i][i].re + mu.re, im: a[i][i].im + mu.im };
  }
  return out;
}
/** vlastní vektor k číslu λ: inverzní iterace */
export function eigenvector(M: readonly (readonly number[])[], l: Cx): Cx[] {
  const n = M.length;
  const size = Math.max(...M.flatMap((r) => r.map(Math.abs)));
  const s = { re: l.re + 1e-10 * size, im: l.im };
  let x: Cx[] = Array.from({ length: n }, (_, i) => ({ re: 1 + 0.1 * i, im: 0 }));
  for (let pass = 0; pass < 3; pass++) {
    const a = M.map((r, i) => r.map((v, j): Cx => (i === j ? { re: v - s.re, im: -s.im } : { re: v, im: 0 })));
    const b = x.map((v) => ({ ...v }));
    for (let k = 0; k < n; k++) {
      let p = k;
      for (let i = k + 1; i < n; i++) if (abs(a[i][k]) > abs(a[p][k])) p = i;
      [a[k], a[p]] = [a[p], a[k]];
      [b[k], b[p]] = [b[p], b[k]];
      if (!abs(a[k][k])) a[k][k] = { re: 1e-14 * size, im: 0 };
      for (let i = k + 1; i < n; i++) {
        const m = over(a[i][k], a[k][k]);
        for (let j = k; j < n; j++) a[i][j] = sub(a[i][j], mul(m, a[k][j]));
        b[i] = sub(b[i], mul(m, b[k]));
      }
    }
    for (let i = n - 1; i >= 0; i--) {
      for (let j = i + 1; j < n; j++) b[i] = sub(b[i], mul(a[i][j], b[j]));
      b[i] = over(b[i], a[i][i]);
    }
    const top = Math.max(...b.map(abs));
    x = b.map((v) => ({ re: v.re / top, im: v.im / top }));
  }
  return x;
}

export type ModeName = "short" | "phugoid" | "height" | "dutch" | "roll" | "spiral" | "long" | "lateral" | "mixed";
export type Mode = { name: ModeName; /** část rozpadlého kmitu na dva neperiodické pohyby */ l: Cx; period?: number; /** poměrný útlum */ zeta?: number; /** doba na poloviční, u nestabilního na dvojnásobnou výchylku s */ half: number; stable: boolean };
/** podíl podélných stavů ve tvaru kmitu: 1 = jen podélný, 0 = jen stranový */
function longShare(v: Cx[], V: number): number {
  const w = [1 / V, 1 / V, 1 / V, 1, 1, 1, 1, 1, 9.81 / (V * V)];
  const e = v.map((c, i) => (abs(c) * w[i]) ** 2);
  const lon = e[0] + e[2] + e[4] + e[7] + (e[8] ?? 0);
  return lon / (lon + e[1] + e[3] + e[5] + e[6]);
}
export function modesOf(l: Linear, V: number): Mode[] {
  const scale = [V, V, V, 1, 1, 1, 1, 1, (V * V) / 9.81];
  const A = l.A.map((r, i) => r.map((v, j) => (v * scale[j]) / scale[i]));
  const all = eigenvalues(A).filter((e) => e.im > -1e-9 * (1 + abs(e)));
  const one = (e: Cx, name: ModeName): Mode => {
    const c = e.im > 1e-7 * (1 + Math.abs(e.re));
    const wn = abs(e);
    return { name, l: c ? e : { re: e.re, im: 0 }, ...(c ? { period: (2 * Math.PI) / e.im, zeta: -e.re / wn } : {}), half: Math.LN2 / Math.abs(e.re), stable: e.re < 0 };
  };
  const shared = all.map((e) => {
    const v = eigenvector(A, e);
    return { e, s: longShare(v.map((c, i) => ({ re: c.re * scale[i], im: c.im * scale[i] })), V) };
  });
  const by = (f: (s: number) => boolean) => shared.filter((q) => f(q.s)).map((q) => q.e).sort((a, b) => abs(b) - abs(a));
  const [lon, lat, mix] = [by((s) => s > 0.7), by((s) => s < 0.3), by((s) => s >= 0.3 && s <= 0.7)];
  const wave = (e: Cx) => e.im > 1e-7 * (1 + Math.abs(e.re));
  const out: Mode[] = [];
  const w = lon.filter(wave);
  const r = lon.filter((e) => !wave(e));
  if (w.length === 2) out.push(one(w[0], "short"), one(w[1], "phugoid"), ...r.map((e) => one(e, "height")));
  else out.push(...lon.map((e, i) => one(e, w.length === 1 && wave(e) ? (i === 0 ? "short" : "phugoid") : "long")));
  const lw = lat.filter(wave);
  const lr = lat.filter((e) => !wave(e));
  if (lw.length === 1 && lr.length === 2) out.push(one(lw[0], "dutch"), one(lr[0], "roll"), one(lr[1], "spiral"));
  else out.push(...lat.map((e) => one(e, "lateral")));
  out.push(...mix.map((e) => one(e, "mixed")));
  return out;
}
