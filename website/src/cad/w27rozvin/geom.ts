/**
 * Vlna 27 (RZ27) – matematické jádro rozvinů bez OCCT: plochy z přímek (tvořicích čar) a jejich rozvinutí do roviny.
 *
 * Plocha = pás přímek `Ruling[]` (a = dolní, b = horní konec). Mezi sousedními přímkami leží rovinné trojúhelníky, takže pás
 * jde rozvinout přesně; s hustotou přímek konverguje k hladké stočitelné ploše. Aby hladká plocha byla opravdu stočitelná,
 * volí přímky mezi dvěma vypuklými profily `zipper` tak, že rovina každého trojúhelníku se dotýká obou profilů (tečny na
 * obou koncích leží v jedné rovině) – ne podle stejného parametru.
 */
import type { Vec2, Vec3 } from "../types";

export type Ruling = { a: Vec3; b: Vec3 };
export type FlatRuling = { a: Vec2; b: Vec2 };

export const v3 = {
  sub: (p: Vec3, q: Vec3): Vec3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]],
  add: (p: Vec3, q: Vec3): Vec3 => [p[0] + q[0], p[1] + q[1], p[2] + q[2]],
  mul: (p: Vec3, k: number): Vec3 => [p[0] * k, p[1] * k, p[2] * k],
  dot: (p: Vec3, q: Vec3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2],
  cross: (p: Vec3, q: Vec3): Vec3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]],
  len: (p: Vec3) => Math.hypot(p[0], p[1], p[2]),
  dist: (p: Vec3, q: Vec3) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]),
  unit: (p: Vec3): Vec3 => {
    const l = Math.hypot(p[0], p[1], p[2]) || 1;
    return [p[0] / l, p[1] / l, p[2] / l];
  },
  lerp: (p: Vec3, q: Vec3, t: number): Vec3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t],
};
export const d2 = (p: Vec2, q: Vec2) => Math.hypot(p[0] - q[0], p[1] - q[1]);
export const lerp2 = (p: Vec2, q: Vec2, t: number): Vec2 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];

export const polyLen2 = (p: Vec2[]) => p.reduce((s, q, i) => (i ? s + d2(p[i - 1], q) : 0), 0);
export const polyLen3 = (p: Vec3[]) => p.reduce((s, q, i) => (i ? s + v3.dist(p[i - 1], q) : 0), 0);
export function polyArea(p: Vec2[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    s += p[i][0] * q[1] - q[0] * p[i][1];
  }
  return s / 2;
}
export function box2(p: Vec2[]): [Vec2, Vec2] {
  const lo: Vec2 = [Infinity, Infinity];
  const hi: Vec2 = [-Infinity, -Infinity];
  for (const q of p) for (const k of [0, 1] as const) {
    lo[k] = Math.min(lo[k], q[k]);
    hi[k] = Math.max(hi[k], q[k]);
  }
  return [lo, hi];
}

/** plocha pásu v prostoru (součet trojúhelníků) */
export function stripArea(r: Ruling[]): number {
  let s = 0;
  const tri = (p: Vec3, q: Vec3, w: Vec3) => v3.len(v3.cross(v3.sub(q, p), v3.sub(w, p))) / 2;
  for (let i = 0; i + 1 < r.length; i++) s += tri(r[i].a, r[i + 1].a, r[i].b) + tri(r[i + 1].a, r[i + 1].b, r[i].b);
  return s;
}

/** bod vpravo od směru p→q (y nahoru) ve vzdálenostech dp od p a dq od q */
function placeRight(p: Vec2, q: Vec2, dp: number, dq: number): Vec2 {
  const l = d2(p, q);
  if (l < 1e-12) return [p[0] + dp, p[1]];
  const x = (dp * dp - dq * dq + l * l) / (2 * l);
  const h = Math.sqrt(Math.max(0, dp * dp - x * x));
  const ex = (q[0] - p[0]) / l;
  const ey = (q[1] - p[1]) / l;
  return [p[0] + ex * x + ey * h, p[1] + ey * x - ex * h];
}

/**
 * Rozvin pásu do roviny po trojúhelnících (vzdálenosti se zachovají přesně). První přímka stojí svisle v počátku, další jdou
 * doprava = pohled na plech z vnější strany, jdou-li přímky při pohledu shora proti směru hodin.
 */
export function flattenStrip(r: Ruling[]): FlatRuling[] {
  if (!r.length) return [];
  const out: FlatRuling[] = [{ a: [0, 0], b: [0, v3.dist(r[0].a, r[0].b)] }];
  for (let i = 0; i + 1 < r.length; i++) {
    const p = r[i];
    const n = r[i + 1];
    const f = out[i];
    const a = v3.dist(p.a, n.a) < 1e-12 ? f.a : placeRight(f.a, f.b, v3.dist(p.a, n.a), v3.dist(p.b, n.a));
    const b = v3.dist(p.b, n.b) < 1e-12 ? f.b : placeRight(a, f.b, v3.dist(n.a, n.b), v3.dist(p.b, n.b));
    out.push({ a, b });
  }
  return out;
}

// ---------- vypuklé profily ----------

/** rovina profilu: počátek a osy X, Y (N = X × Y míří od prvního profilu ke druhému) */
export type Frame = { o: Vec3; x: Vec3; y: Vec3 };
export const inFrame = (f: Frame, p: Vec2): Vec3 => v3.add(f.o, v3.add(v3.mul(f.x, p[0]), v3.mul(f.y, p[1])));

/** vypuklý profil proti směru hodin? (kolineární body smí být) */
export function isConvexCcw(p: Vec2[]): boolean {
  const n = p.length;
  if (n < 3) return false;
  const [lo, hi] = box2(p);
  const eps = 1e-9 * Math.max(hi[0] - lo[0], hi[1] - lo[1]) ** 2;
  let turn = 0;
  for (let i = 0; i < n; i++) {
    const a = p[i];
    const b = p[(i + 1) % n];
    const c = p[(i + 2) % n];
    const u: Vec2 = [b[0] - a[0], b[1] - a[1]];
    const w: Vec2 = [c[0] - b[0], c[1] - b[1]];
    const cr = u[0] * w[1] - u[1] * w[0];
    if (cr < -eps) return false;
    turn += Math.atan2(cr, u[0] * w[0] + u[1] * w[1]);
  }
  return Math.abs(turn - 2 * Math.PI) < 1e-3;
}

/** index bodu druhého profilu, kterého se dotkne rovina vedená hranou a_i a_{i+1} */
function touch(A: Vec3[], B: Vec3[], i: number): number {
  const a = A[i];
  const e = v3.sub(A[(i + 1) % A.length], a);
  let best = 0;
  let n = v3.cross(e, v3.sub(B[0], a));
  for (let k = 1; k < B.length; k++) {
    const d = v3.sub(B[k], a);
    if (v3.dot(n, d) > 1e-12 * v3.len(n) * v3.len(d)) {
      best = k;
      n = v3.cross(e, d);
    }
  }
  return best;
}

/**
 * Stočitelná plocha mezi dvěma vypuklými mnohoúhelníky v prostoru (oba proti směru hodin při pohledu od B k A, tj. shora).
 * Postupuje po obvodu jako při balení: další trojúhelník je ten, jehož rovina se dotýká obou profilů. `start` = index bodu
 * prvního profilu, kde leží šev. Poslední přímka = první (uzavřený pás). `B` smí být jediný bod (vrchol kužele).
 */
export function zipper(A: Vec3[], B: Vec3[], start = 0): Ruling[] {
  const n = A.length;
  const m = B.length;
  const i0 = ((start % n) + n) % n;
  if (m === 1) return Array.from({ length: n + 1 }, (_, k) => ({ a: A[(i0 + k) % n], b: B[0] }));
  // švová přímka: ze všech dotykových přímek bodu a_i0 nejkratší
  let j0 = touch(A, B, (i0 - 1 + n) % n);
  const j1 = touch(A, B, i0);
  let bj = j0;
  for (let j = j0; ; j = (j + 1) % m) {
    if (v3.dist(A[i0], B[j]) < v3.dist(A[i0], B[bj]) - 1e-9) bj = j;
    if (j === j1) break;
  }
  j0 = bj;
  const out: Ruling[] = [{ a: A[i0], b: B[j0] }];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    const a = A[(i0 + i) % n];
    const b = B[(j0 + j) % m];
    const an = A[(i0 + i + 1) % n];
    const bn = B[(j0 + j + 1) % m];
    let stepA: boolean;
    if (i >= n) stepA = false;
    else if (j >= m) stepA = true;
    else {
      const n1 = v3.unit(v3.cross(v3.sub(an, a), v3.sub(b, a)));
      const n2 = v3.unit(v3.cross(v3.sub(bn, a), v3.sub(b, a)));
      const d1 = v3.dot(n1, v3.sub(bn, a));
      const d2_ = v3.dot(n2, v3.sub(an, a));
      const tie = 1e-9 * (v3.dist(an, a) + v3.dist(bn, b));
      stepA = Math.abs(d1) < tie && Math.abs(d2_) < tie ? v3.dist(an, b) <= v3.dist(a, bn) : d1 < d2_;
    }
    if (stepA) i++;
    else j++;
    out.push({ a: A[(i0 + i) % n], b: B[(j0 + j) % m] });
  }
  return out;
}

/** největší přesah profilů přes rovinu některého trojúhelníku (0 = plocha je hranice vypuklého obalu = stočitelná) */
export function hullError(r: Ruling[], A: Vec3[], B: Vec3[]): number {
  let worst = 0;
  const step = Math.max(1, Math.floor(r.length / 90));
  const pa = A.filter((_, k) => k % Math.max(1, Math.floor(A.length / 90)) === 0);
  const pb = B.filter((_, k) => k % Math.max(1, Math.floor(B.length / 90)) === 0);
  for (const f of facets(r).filter((_, k) => k % step === 0)) for (const p of [...pa, ...pb]) worst = Math.max(worst, v3.dot(f.n, p) - f.c);
  return worst;
}

/** roviny trojúhelníků pásu (vnější jednotková normála, n·x = c); zvrhlé trojúhelníky vynechá */
export function facets(r: Ruling[]): { n: Vec3; c: number; i: number }[] {
  const out: { n: Vec3; c: number; i: number }[] = [];
  const add = (p: Vec3, q: Vec3, w: Vec3, i: number) => {
    const cr = v3.cross(v3.sub(q, p), v3.sub(w, p));
    const l = v3.len(cr);
    if (l < 1e-9 * Math.max(1e-6, v3.dist(p, w))) return;
    const n = v3.mul(cr, 1 / l);
    out.push({ n, c: v3.dot(n, p), i });
  };
  for (let i = 0; i + 1 < r.length; i++) {
    add(r[i].a, r[i + 1].a, r[i].b, i);
    add(r[i + 1].a, r[i + 1].b, r[i].b, i);
  }
  return out;
}

/** průnik polorovin n·p ≤ c seřazených podle úhlu normály (uzavřený vypuklý mnohoúhelník); [] = prázdný */
export function halfplanes(hs: { n: Vec2; c: number }[]): Vec2[] {
  const h = hs.map((x) => ({ ...x, t: Math.atan2(x.n[1], x.n[0]) })).sort((p, q) => p.t - q.t || p.c - q.c);
  const uniq: typeof h = [];
  for (const x of h) {
    const l = uniq[uniq.length - 1];
    if (l && x.t - l.t < 1e-10) {
      if (x.c < l.c) uniq[uniq.length - 1] = x;
    } else uniq.push(x);
  }
  const meet = (p: (typeof h)[0], q: (typeof h)[0]): Vec2 => {
    const det = p.n[0] * q.n[1] - p.n[1] * q.n[0];
    return [(p.c * q.n[1] - q.c * p.n[1]) / det, (p.n[0] * q.c - q.n[0] * p.c) / det];
  };
  const out = (x: (typeof h)[0], p: Vec2) => x.n[0] * p[0] + x.n[1] * p[1] > x.c + 1e-11;
  const dq: typeof h = [];
  const pt: Vec2[] = [];
  for (const x of uniq) {
    while (pt.length && out(x, pt[pt.length - 1])) (pt.pop(), dq.pop());
    while (pt.length && out(x, pt[0])) (pt.shift(), dq.shift());
    if (dq.length) {
      const l = dq[dq.length - 1];
      if (l.n[0] * x.n[1] - l.n[1] * x.n[0] <= 0) return []; // mezera ≥ 180° = prázdný / neomezený
      pt.push(meet(l, x));
    }
    dq.push(x);
  }
  while (pt.length > 1 && out(dq[0], pt[pt.length - 1])) (pt.pop(), dq.pop());
  while (pt.length > 1 && out(dq[dq.length - 1], pt[0])) (pt.shift(), dq.shift());
  if (dq.length < 3) return [];
  pt.push(meet(dq[dq.length - 1], dq[0]));
  // slít body totožné v rámci zaokrouhlení
  const res: Vec2[] = [];
  for (const p of pt) if (!res.length || d2(res[res.length - 1], p) > 1e-9) res.push(p);
  if (res.length > 1 && d2(res[0], res[res.length - 1]) <= 1e-9) res.pop();
  return res.length >= 3 && polyArea(res) > 1e-9 ? res : [];
}

/** profil plochy odsazené o `delta` podél normály (+ ven, − dovnitř) v rovině `f`; [] = v této rovině už plocha není */
export function offsetProfile(fs: { n: Vec3; c: number }[], f: Frame, delta: number): Vec2[] {
  const hs: { n: Vec2; c: number }[] = [];
  for (const { n, c } of fs) {
    const nx = v3.dot(n, f.x);
    const ny = v3.dot(n, f.y);
    const l = Math.hypot(nx, ny);
    if (l < 1e-9) continue;
    hs.push({ n: [nx / l, ny / l], c: (c + delta - v3.dot(n, f.o)) / l });
  }
  return halfplanes(hs);
}

/** bod nejblíž všem odsazeným rovinám (vrchol odsazeného kužele) – nejmenší čtverce; `res` = největší zbytek */
export function offsetApex(fs: { n: Vec3; c: number }[], delta: number): { p: Vec3; res: number } {
  const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const q = [0, 0, 0];
  for (const { n, c } of fs) for (let i = 0; i < 3; i++) {
    q[i] += n[i] * (c + delta);
    for (let j = 0; j < 3; j++) M[i][j] += n[i] * n[j];
  }
  const det = (m: number[][]) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const D = det(M);
  const p = [0, 1, 2].map((k) => det(M.map((row, i) => row.map((x, j) => (j === k ? q[i] : x)))) / D) as Vec3;
  let res = 0;
  for (const { n, c } of fs) res = Math.max(res, Math.abs(v3.dot(n, p) - c - delta));
  return { p, res };
}

// ---------- ohyb pásu ----------

/** úhel ohybu na každé přímce pásu [rad] (+ = vypuklý ven); první a poslední 0 */
export function foldAngles(r: Ruling[]): number[] {
  const nrm = (p: Vec3, q: Vec3, w: Vec3) => v3.cross(v3.sub(q, p), v3.sub(w, p));
  const ok = (n: Vec3) => v3.len(n) > 1e-12;
  const out = r.map(() => 0);
  let prev: Vec3 | null = null;
  for (let i = 0; i + 1 < r.length; i++) {
    const t = [nrm(r[i].a, r[i + 1].a, r[i].b), nrm(r[i + 1].a, r[i + 1].b, r[i].b)].filter(ok).map(v3.unit);
    if (!t.length) continue;
    if (prev) {
      const ax = v3.unit(v3.sub(r[i].b, r[i].a));
      out[i] += Math.atan2(v3.dot(v3.cross(prev, t[0]), ax), v3.dot(prev, t[0]));
    }
    // rovinný čtyřúhelník = 0; zbytek po úhlopříčce připočten k následující přímce
    if (t.length > 1) out[i + 1] += Math.atan2(v3.dot(v3.cross(t[0], t[1]), v3.unit(v3.sub(r[i].b, r[i + 1].a))), v3.dot(t[0], t[1]));
    prev = t[t.length - 1];
  }
  return out;
}

/** méně přímek pro náhled a těleso: hustě v ohybu, řídce v rovině; `step` = největší natočení mezi přímkami [rad] */
export function thinStrip(r: Ruling[], step: number): number[] {
  const f = foldAngles(r);
  const total = polyLen3(r.map((x) => x.a)) + polyLen3(r.map((x) => x.b));
  const keep = [0];
  let acc = 0;
  for (let i = 1; i + 1 < r.length; i++) {
    acc += Math.abs(f[i]);
    const big = Math.max(v3.dist(r[i].a, r[i + 1].a) + v3.dist(r[i].b, r[i + 1].b), v3.dist(r[i].a, r[i - 1].a) + v3.dist(r[i].b, r[i - 1].b)) > total * 0.02 && Math.abs(f[i]) > 1e-6;
    if (acc >= step * 0.999 || big) {
      keep.push(i);
      acc = 0;
    }
  }
  if (keep[keep.length - 1] !== r.length - 1) keep.push(r.length - 1);
  return keep;
}

/**
 * Pás stočený z rozvinu jen na zlomek `f` ohybu (0 = rovný plech, 1 = hotový tvar). Délky se nemění – trojúhelníky se jen
 * natáčejí kolem přímek. Rozvíjí se od prostřední přímky na obě strany. Slouží posuvníku i zpětné kontrole (f = 1 z rozvinu).
 */
export function poseStrip(r: Ruling[], flat: FlatRuling[], f: number, anchor = r.length >> 1): Ruling[] {
  const n = r.length;
  if (n < 2) return r;
  type Tri = { p: Vec3; q: Vec3; w: Vec3; P: Vec2; Q: Vec2; W: Vec2 };
  // posloupnost trojúhelníků: (a_i, b_i, a_i+1), (b_i, a_i+1, b_i+1); společná hrana = p→q
  const tris: Tri[] = [];
  for (let i = 0; i + 1 < n; i++) {
    tris.push({ p: r[i].a, q: r[i].b, w: r[i + 1].a, P: flat[i].a, Q: flat[i].b, W: flat[i + 1].a });
    tris.push({ p: r[i + 1].a, q: r[i].b, w: r[i + 1].b, P: flat[i + 1].a, Q: flat[i].b, W: flat[i + 1].b });
  }
  const pos: Vec3[] = new Array(2 * n); // 2i = a_i, 2i+1 = b_i
  const idx = (t: number): [number, number, number] => {
    const i = t >> 1;
    return t % 2 === 0 ? [2 * i, 2 * i + 1, 2 * i + 2] : [2 * i + 2, 2 * i + 1, 2 * i + 3];
  };
  const area = (t: Tri) => Math.abs((t.Q[0] - t.P[0]) * (t.W[1] - t.P[1]) - (t.Q[1] - t.P[1]) * (t.W[0] - t.P[0]));
  const nrm = (t: Tri): Vec3 | null => {
    const c = v3.cross(v3.sub(t.w, t.p), v3.sub(t.q, t.p));
    return v3.len(c) < 1e-12 ? null : v3.unit(c);
  };
  // orientace: normála ven = (w − p) × (q − p) pro oba druhy (druhý trojúhelník má W také vpravo od P→Q)
  const N = tris.map(nrm);
  let t0 = Math.min(tris.length - 1, Math.max(0, 2 * anchor));
  while (t0 > 0 && (!N[t0] || area(tris[t0]) < 1e-9)) t0--;
  while (t0 < tris.length && !N[t0]) t0++;
  if (t0 >= tris.length) return r;
  const [i0, i1, i2] = idx(t0);
  pos[i0] = tris[t0].p;
  pos[i1] = tris[t0].q;
  pos[i2] = tris[t0].w;
  const place = (e0: number, e1: number, E0: Vec2, E1: Vec2, W: Vec2, nn: Vec3): Vec3 => {
    const l = d2(E0, E1);
    const ex: Vec2 = l > 1e-12 ? [(E1[0] - E0[0]) / l, (E1[1] - E0[1]) / l] : [0, 1];
    const x = (W[0] - E0[0]) * ex[0] + (W[1] - E0[1]) * ex[1];
    const h = (W[0] - E0[0]) * ex[1] - (W[1] - E0[1]) * ex[0]; // + = vpravo
    const e = v3.unit(v3.sub(pos[e1], pos[e0]));
    return v3.add(pos[e0], v3.add(v3.mul(e, x), v3.mul(v3.cross(e, nn), h)));
  };
  const turn = (nn: Vec3, from: Vec3, to: Vec3, axis3: Vec3, axis: Vec3): Vec3 => {
    const a = Math.atan2(v3.dot(v3.cross(from, to), axis3), v3.dot(from, to)) * f;
    return v3.add(v3.mul(nn, Math.cos(a)), v3.mul(v3.cross(axis, nn), Math.sin(a)));
  };
  // vpřed
  let nn = N[t0]!;
  let last = N[t0]!;
  for (let t = t0 + 1; t < tris.length; t++) {
    const [p, q, w] = idx(t);
    const T = tris[t];
    if (N[t]) {
      nn = turn(nn, last, N[t]!, v3.unit(v3.sub(T.q, T.p)), v3.unit(v3.sub(pos[q], pos[p])));
      last = N[t]!;
    }
    pos[w] = d2(T.W, T.P) < 1e-12 ? pos[p] : d2(T.W, T.Q) < 1e-12 ? pos[q] : place(p, q, T.P, T.Q, T.W, nn);
  }
  // vzad: trojúhelník t má společnou hranu s t+1; neznámý je jeho vrchol, který v t+1 není
  nn = N[t0]!;
  last = N[t0]!;
  for (let t = t0 - 1; t >= 0; t--) {
    const [p, q, w] = idx(t);
    const T = tris[t];
    const nx = tris[t + 1];
    // společná hrana s následujícím = jeho (p, q)
    const [e0, e1] = idx(t + 1);
    if (N[t]) {
      nn = turn(nn, last, N[t]!, v3.unit(v3.sub(nx.q, nx.p)), v3.unit(v3.sub(pos[e1], pos[e0])));
      last = N[t]!;
    }
    const miss = [p, q, w].find((k) => k !== e0 && k !== e1)!;
    const M = miss === p ? T.P : miss === q ? T.Q : T.W;
    pos[miss] = d2(M, nx.P) < 1e-12 ? pos[e0] : d2(M, nx.Q) < 1e-12 ? pos[e1] : place(e0, e1, nx.P, nx.Q, M, nn);
  }
  return r.map((_, i) => ({ a: pos[2 * i], b: pos[2 * i + 1] }));
}

// ---------- obrys: úsečky a oblouky v dané přesnosti ----------

/** křivka z úseček a oblouků (bulge jako v DXF: tan(úhel/4), + = proti směru hodin) */
export type Curve = { pts: Vec2[]; bulges: number[] };

function arcOf(p: Vec2, m: Vec2, q: Vec2): { c: Vec2; r: number; bulge: number } | null {
  const ax = m[0] - p[0];
  const ay = m[1] - p[1];
  const bx = q[0] - p[0];
  const by = q[1] - p[1];
  const det = 2 * (ax * by - ay * bx);
  const chord = Math.hypot(bx, by);
  if (chord < 1e-9 || Math.abs(det) < 1e-9 * chord) return null;
  const a2 = ax * ax + ay * ay;
  const b2 = bx * bx + by * by;
  const c: Vec2 = [p[0] + (by * a2 - ay * b2) / det, p[1] + (ax * b2 - bx * a2) / det];
  const r = d2(c, p);
  // výška oblouku nad tětivou na straně bodu m
  const h = ((m[0] - p[0]) * by - (m[1] - p[1]) * bx) / chord; // + = m vpravo od p→q (proti směru hodin)
  const mid: Vec2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  const dc = ((c[0] - mid[0]) * by - (c[1] - mid[1]) * bx) / chord; // střed vpravo +
  const sag = h > 0 ? r + dc : r - dc;
  return { c, r, bulge: (Math.sign(h) * (2 * sag)) / chord };
}

/** nahradí hustou lomenou čáru úsečkami a oblouky s odchylkou nejvýš `tol` */
export function fitCurve(p: Vec2[], tol: number): Curve {
  const pts: Vec2[] = [p[0]];
  const bulges: number[] = [];
  const line = (i: number, j: number) => {
    const l = d2(p[i], p[j]) || 1;
    const ux = (p[j][0] - p[i][0]) / l;
    const uy = (p[j][1] - p[i][1]) / l;
    let along = 0;
    for (let k = i + 1; k < j; k++) {
      const s = (p[k][0] - p[i][0]) * ux + (p[k][1] - p[i][1]) * uy;
      if (Math.abs((p[k][0] - p[i][0]) * uy - (p[k][1] - p[i][1]) * ux) > tol || s < along - 1e-9 || s > l + 1e-9) return false;
      along = s;
    }
    return true;
  };
  const arc = (i: number, j: number) => {
    if (j - i < 3) return null;
    const a = arcOf(p[i], p[(i + j) >> 1], p[j]);
    if (!a || a.r > 1e6 || Math.abs(a.bulge) > 0.99) return null;
    for (let k = i + 1; k <= j; k++) {
      if (Math.abs(d2(p[k], a.c) - a.r) > tol) return null;
      // sousední body musí jít po oblouku týmž směrem (ne přeskok přes roh)
      const s = (p[k - 1][0] - a.c[0]) * (p[k][1] - a.c[1]) - (p[k - 1][1] - a.c[1]) * (p[k][0] - a.c[0]);
      if (s * Math.sign(a.bulge) < 0) return null;
      const m: Vec2 = [(p[k - 1][0] + p[k][0]) / 2, (p[k - 1][1] + p[k][1]) / 2];
      if (a.r - d2(m, a.c) > tol) return null;
    }
    return a;
  };
  const reach = (i: number, ok: (j: number) => boolean) => {
    const n = p.length - 1;
    let lo = i + 1;
    let st = 1;
    while (lo < n && ok(Math.min(n, lo + st))) {
      lo = Math.min(n, lo + st);
      st *= 2;
    }
    while (st > 1) {
      st >>= 1;
      if (lo + st <= n && ok(lo + st)) lo += st;
    }
    return lo;
  };
  for (let i = 0; i < p.length - 1; ) {
    const jl = reach(i, (j) => line(i, j));
    let j = jl;
    let b = 0;
    if (jl < p.length - 1) {
      // oblouk smí začít až od 3 úseků – zkoušet od délky přímky výš
      const from = Math.max(i + 3, jl);
      if (from < p.length && arc(i, from)) {
        const ja = reach(i, (k) => k < from || !!arc(i, k));
        if (ja > jl) {
          const a = arc(i, ja);
          if (a) {
            j = ja;
            b = a.bulge;
          }
        }
      }
    }
    pts.push(p[j]);
    bulges.push(b);
    i = j;
  }
  return { pts, bulges };
}

/** body křivky s oblouky (pro náhled, obsah, délku) */
export function curvePoints(c: Curve, chord = 0.01): Vec2[] {
  const out: Vec2[] = [c.pts[0]];
  c.bulges.forEach((b, i) => {
    const p = c.pts[i];
    const q = c.pts[i + 1];
    if (b) {
      const ang = 4 * Math.atan(b);
      const l = d2(p, q);
      const r = l / (2 * Math.sin(ang / 2)); // + střed vlevo
      const h = r * Math.cos(ang / 2);
      const ctr: Vec2 = [(p[0] + q[0]) / 2 - ((q[1] - p[1]) / l) * h, (p[1] + q[1]) / 2 + ((q[0] - p[0]) / l) * h];
      const R = Math.abs(r);
      const n = Math.max(2, Math.ceil(Math.abs(ang) / (2 * Math.acos(Math.max(0.5, 1 - chord / R)))));
      const a0 = Math.atan2(p[1] - ctr[1], p[0] - ctr[0]);
      for (let k = 1; k < n; k++) out.push([ctr[0] + R * Math.cos(a0 + (ang * k) / n), ctr[1] + R * Math.sin(a0 + (ang * k) / n)]);
    }
    out.push(q);
  });
  return out;
}

/** posune lomenou čáru o `w` vlevo od jejího směru (přídavek na šev); konce posouvá kolmo */
export function offsetLeft(p: Vec2[], w: number): Vec2[] {
  const src = p.filter((q, i) => !i || d2(q, p[i - 1]) > 1e-7);
  const nl = (a: Vec2, b: Vec2): Vec2 => {
    const l = d2(a, b) || 1;
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
  };
  return src.map((q, i) => {
    const n0 = i ? nl(src[i - 1], q) : nl(q, src[1]);
    const n1 = i < src.length - 1 ? nl(q, src[i + 1]) : n0;
    const k = 1 + n0[0] * n1[0] + n0[1] * n1[1];
    const s = w / Math.max(0.3, k);
    return [q[0] + (n0[0] + n1[0]) * s, q[1] + (n0[1] + n1[1]) * s];
  });
}

/** nejmenší obdélník kolem obrysu (natočení po 1°): šířka ≥ výška */
export function minRect(p: Vec2[]): { w: number; h: number; deg: number } {
  let best = { w: Infinity, h: Infinity, deg: 0 };
  const src = p.length > 400 ? p.filter((_, i) => i % Math.ceil(p.length / 400) === 0) : p;
  for (let g = 0; g < 180; g++) {
    const c = Math.cos((g * Math.PI) / 180);
    const s = Math.sin((g * Math.PI) / 180);
    const [lo, hi] = box2(src.map((q) => [q[0] * c + q[1] * s, -q[0] * s + q[1] * c]));
    const w = hi[0] - lo[0];
    const h = hi[1] - lo[1];
    if (w * h < best.w * best.h - 1e-6 && w >= h - 1e-6) best = { w, h, deg: g };
  }
  return best;
}

/** vejde se obrys na tabuli W × H (v některém natočení)? */
export function fitsSheet(p: Vec2[], W: number, H: number): boolean {
  const L = Math.max(W, H);
  const S = Math.min(W, H);
  const src = p.length > 400 ? p.filter((_, i) => i % Math.ceil(p.length / 400) === 0) : p;
  for (let g = 0; g < 180; g++) {
    const c = Math.cos((g * Math.PI) / 180);
    const s = Math.sin((g * Math.PI) / 180);
    const [lo, hi] = box2(src.map((q) => [q[0] * c + q[1] * s, -q[0] * s + q[1] * c]));
    if (hi[0] - lo[0] <= L + 1e-6 && hi[1] - lo[1] <= S + 1e-6) return true;
  }
  return false;
}
