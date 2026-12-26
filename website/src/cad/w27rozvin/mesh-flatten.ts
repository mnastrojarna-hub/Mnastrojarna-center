/**
 * Vlna 27 (RZ27-04) – přibližné zploštění obecné plochy ze sítě trojúhelníků (LSCM jako start, pak ARAP = co nejméně natáhnout).
 * U každého trojúhelníku se ze skutečné změny tvaru spočítá, o kolik % se plech musí natáhnout nebo stlačit. Bez OCCT.
 */
import { tr } from "../i18n";
import type { Vec2, Vec3 } from "../types";
import { v3 } from "./geom";

export type Mesh = { p: Vec3[]; t: [number, number, number][] };
export type FlatMesh = {
  uv: Vec2[];
  mesh: Mesh;
  /** na trojúhelník: největší natažení (+) nebo stlačení (−) při tváření z rovného plechu, poměrně */
  strain: Float64Array;
  max: number;
  min: number;
  loops: number[][];
  /** plocha se kvůli rozvinutí rozřízla (uzavřený pás) */
  cut: boolean;
};

const err = (s: string): never => {
  throw new Error(s);
};

/** okrajové smyčky (indexy vrcholů), pořadí podle orientace trojúhelníků */
export function boundary(m: Mesh): number[][] {
  const seen = new Map<string, number>();
  for (const [a, b, c] of m.t) for (const [i, j] of [[a, b], [b, c], [c, a]]) {
    const k = `${i},${j}`;
    if (seen.has(k)) err(tr("Rozvin plochy: vybrané plochy na sebe navazují s opačnou orientací nebo se jich na jedné hraně stýká víc – vyberte je po částech."));
    seen.set(k, 1);
  }
  const next = new Map<number, number[]>();
  for (const k of seen.keys()) {
    const [i, j] = k.split(",").map(Number);
    if (!seen.has(`${j},${i}`)) next.set(i, [...(next.get(i) ?? []), j]);
  }
  const loops: number[][] = [];
  while (next.size) {
    const s = next.keys().next().value as number;
    const l = [s];
    for (let v = s; ; ) {
      const q = next.get(v);
      if (!q?.length) break;
      const w = q.pop()!;
      if (!q.length) next.delete(v);
      if (w === s) break;
      l.push(w);
      v = w;
    }
    loops.push(l);
  }
  return loops;
}
/** souvislé části sítě */
export function components(m: Mesh): Mesh[] {
  const par = m.p.map((_, i) => i);
  const f = (i: number): number => (par[i] === i ? i : (par[i] = f(par[i])));
  for (const [a, b, c] of m.t) (par[f(a)] = f(b)), (par[f(b)] = f(c));
  const out = new Map<number, Mesh & { ix: Map<number, number> }>();
  for (const t of m.t) {
    const r = f(t[0]);
    if (!out.has(r)) out.set(r, { p: [], t: [], ix: new Map() });
    const c = out.get(r)!;
    c.t.push(t.map((v) => {
      if (!c.ix.has(v)) (c.ix.set(v, c.p.length), c.p.push(m.p[v]));
      return c.ix.get(v)!;
    }) as [number, number, number]);
  }
  return [...out.values()].map(({ p, t }) => ({ p, t }));
}

/**
 * Lepší trojúhelníky na stejných bodech: společná hrana dvou trojúhelníků se překlopí, když proti ní leží úhly se součtem
 * nad 180° (Delaunay). Síť z jádra mívá dlouhé jehly a natažení na nich vychází nadsazené. Přes znatelný ohyb se nepřeklápí.
 */
export function improve(m: Mesh): Mesh {
  const t = m.t.map((x) => [...x] as [number, number, number]);
  const n = m.p.length;
  const own = new Map<number, number>();
  const set = (i: number) => t[i].forEach((a, k) => own.set(a * n + t[i][(k + 1) % 3], i));
  t.forEach((_, i) => set(i));
  const normal = (a: number, b: number, c: number) => v3.cross(v3.sub(m.p[b], m.p[a]), v3.sub(m.p[c], m.p[a]));
  const ang = (o: number, a: number, b: number) => {
    const [u, w] = [v3.sub(m.p[a], m.p[o]), v3.sub(m.p[b], m.p[o])];
    return Math.atan2(v3.len(v3.cross(u, w)), v3.dot(u, w));
  };
  const cosOf = (u: Vec3, w: Vec3) => v3.dot(u, w) / (v3.len(u) * v3.len(w) || 1);
  const queue = [...own.keys()];
  for (let steps = 0; queue.length && steps < 60 * m.t.length; steps++) {
    const e = queue.pop()!;
    const [a, b] = [Math.floor(e / n), e % n];
    const [i, j] = [own.get(a * n + b), own.get(b * n + a)];
    if (i === undefined || j === undefined) continue;
    const c = t[i].find((v) => v !== a && v !== b)!;
    const d = t[j].find((v) => v !== a && v !== b)!;
    if (own.has(c * n + d) || own.has(d * n + c) || ang(c, a, b) + ang(d, a, b) < Math.PI + 1e-6) continue;
    const [n1, n2] = [normal(a, b, c), normal(b, a, d)];
    const [n3, n4] = [normal(a, d, c), normal(d, b, c)];
    if (cosOf(n1, n2) < 0.97 || Math.min(cosOf(n3, n1), cosOf(n3, n2), cosOf(n4, n1), cosOf(n4, n2)) < 0.94) continue;
    own.delete(a * n + b);
    own.delete(b * n + a);
    t[i] = [a, d, c];
    t[j] = [d, b, c];
    set(i);
    set(j);
    queue.push(a * n + d, d * n + b, b * n + c, c * n + a);
  }
  return { p: m.p, t };
}

/** rozřízne pás mezi dvěma okraji nejkratší cestou po hranách */
function cutBetween(m: Mesh, A: number[], B: number[]): Mesh {
  const nb = new Map<number, Map<number, number>>();
  for (const [a, b, c] of m.t) for (const [i, j] of [[a, b], [b, c], [c, a]]) for (const [u, w] of [[i, j], [j, i]]) (nb.get(u) ?? nb.set(u, new Map()).get(u)!).set(w, v3.dist(m.p[i], m.p[j]));
  const dist = new Float64Array(m.p.length).fill(Infinity);
  const prev = new Int32Array(m.p.length).fill(-1);
  const goal = new Set(B);
  const inA = new Set(A);
  const heap: [number, number][] = A.map((v) => [0, v]);
  for (const v of A) dist[v] = 0;
  let end = -1;
  while (heap.length) {
    let bi = 0;
    for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[bi][0]) bi = i;
    const [dd, v] = heap[bi];
    heap[bi] = heap[heap.length - 1];
    heap.pop();
    if (dd > dist[v]) continue;
    if (goal.has(v)) {
      end = v;
      break;
    }
    for (const [w, l] of nb.get(v)!) if (!inA.has(w) && dd + l < dist[w] - 1e-12) (dist[w] = dd + l), (prev[w] = v), heap.push([dd + l, w]);
  }
  if (end < 0) return m;
  const path: number[] = [];
  for (let v = end; v >= 0; v = prev[v]) path.unshift(v);
  const onPath = new Set(path.slice(1).map((v, i) => [`${path[i]},${v}`, `${v},${path[i]}`]).flat());
  const p = m.p.slice();
  const t = m.t.map((x) => [...x] as [number, number, number]);
  path.forEach((v, i) => {
    // trojúhelníky vějíře vlevo od cesty dostanou nový vrchol
    const fan = m.t.map((x, k) => [x, k] as const).filter(([x]) => x.includes(v));
    const left = new Set<number>();
    const has = (x: readonly number[], a: number, b: number) => (x[0] === a && x[1] === b) || (x[1] === a && x[2] === b) || (x[2] === a && x[0] === b);
    const q = fan.filter(([x]) => (i + 1 < path.length && has(x, v, path[i + 1])) || (i > 0 && has(x, path[i - 1], v))).map(([, k]) => k);
    while (q.length) {
      const k = q.pop()!;
      if (left.has(k)) continue;
      left.add(k);
      for (const w of m.t[k]) if (w !== v && !onPath.has(`${v},${w}`)) for (const [x, k2] of fan) if (k2 !== k && x.includes(w)) q.push(k2);
    }
    const nv = p.length;
    p.push(p[v]);
    for (const k of left) t[k] = t[k].map((w) => (w === v ? nv : w)) as [number, number, number];
  });
  return { p, t };
}

type Sparse = { n: number; ptr: Int32Array; ix: Int32Array; v: Float64Array; d: Float64Array };
function sparse(n: number, rows: Map<number, number>[]): Sparse {
  const nz = rows.reduce((s, r) => s + r.size, 0);
  const [ptr, ix, v, d] = [new Int32Array(n + 1), new Int32Array(nz), new Float64Array(nz), new Float64Array(n)];
  let k = 0;
  for (let i = 0; i < n; i++) {
    for (const [j, x] of rows[i]) (ix[k] = j), (v[k] = x), k++, i === j && (d[i] = x);
    ptr[i + 1] = k;
  }
  return { n, ptr, ix, v, d };
}
/** sdružené gradienty s předpodmíněním diagonálou; `fix` = pevné složky */
function cg(A: Sparse, b: Float64Array, x: Float64Array, fix: Uint8Array, tol: number, maxIt: number) {
  const { n, ptr, ix, v, d } = A;
  const mul = (p: Float64Array, o: Float64Array) => {
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let k = ptr[i]; k < ptr[i + 1]; k++) s += v[k] * p[ix[k]];
      o[i] = fix[i] ? 0 : s;
    }
  };
  const r = new Float64Array(n);
  const z = new Float64Array(n);
  const p = new Float64Array(n);
  const q = new Float64Array(n);
  mul(x, r);
  let rz = 0;
  let bn = 0;
  for (let i = 0; i < n; i++) {
    r[i] = fix[i] ? 0 : b[i] - r[i];
    z[i] = r[i] / (d[i] || 1);
    p[i] = z[i];
    rz += r[i] * z[i];
    bn = Math.max(bn, rz);
  }
  const stop = tol * tol * (rz || 1);
  for (let it = 0; it < maxIt && rz > stop; it++) {
    mul(p, q);
    let pq = 0;
    for (let i = 0; i < n; i++) pq += p[i] * q[i];
    if (!(pq > 0)) break;
    const al = rz / pq;
    let rn = 0;
    for (let i = 0; i < n; i++) {
      x[i] += al * p[i];
      r[i] -= al * q[i];
      z[i] = r[i] / (d[i] || 1);
      rn += r[i] * z[i];
    }
    const be = rn / rz;
    rz = rn;
    for (let i = 0; i < n; i++) p[i] = z[i] + be * p[i];
  }
}

function flattenDisc(m: Mesh, iters: number): { uv: Vec2[]; strain: Float64Array; max: number; min: number } {
  const n = m.p.length;
  // místní souřadnice trojúhelníků a váhy (kotangens protilehlého úhlu)
  const loc = m.t.map(([a, b, c]) => {
    const u = v3.sub(m.p[b], m.p[a]);
    const w = v3.sub(m.p[c], m.p[a]);
    const l = v3.len(u) || 1e-12;
    const x = v3.dot(u, w) / l;
    return { q: [[0, 0], [l, 0], [x, v3.len(v3.cross(u, w)) / l]] as [Vec2, Vec2, Vec2] };
  });
  const cot = loc.map(({ q }) =>
    [0, 1, 2].map((k) => {
      const [o, a, b] = [q[k], q[(k + 1) % 3], q[(k + 2) % 3]];
      const [ux, uy, wx, wy] = [a[0] - o[0], a[1] - o[1], b[0] - o[0], b[1] - o[1]];
      return (ux * wx + uy * wy) / Math.max(1e-12, Math.abs(ux * wy - uy * wx));
    }),
  );
  // LSCM: Dirichletova energie − obsah
  const rows = Array.from({ length: 2 * n }, () => new Map<number, number>());
  const add = (i: number, j: number, x: number) => rows[i].set(j, (rows[i].get(j) ?? 0) + x);
  m.t.forEach((t, ti) => {
    for (let k = 0; k < 3; k++) {
      const [i, j] = [t[(k + 1) % 3], t[(k + 2) % 3]];
      const w = cot[ti][k];
      for (const s of [0, n]) (add(i + s, i + s, w), add(j + s, j + s, w), add(i + s, j + s, -w), add(j + s, i + s, -w));
      // 2·obsah = Σ (ui·vj − uj·vi)
      (add(i, j + n, -1), add(j + n, i, -1), add(j, i + n, 1), add(i + n, j, 1));
    }
  });
  const loops = boundary(m);
  const rim = loops.flat();
  // dva nejvzdálenější body okraje pevně
  const far = (a: number) => rim.reduce((b, v) => (v3.dist(m.p[v], m.p[a]) > v3.dist(m.p[b], m.p[a]) ? v : b), rim[0]);
  const p0 = far(rim[0]);
  const p1 = far(p0);
  const x = new Float64Array(2 * n);
  const fix = new Uint8Array(2 * n);
  const L = v3.dist(m.p[p0], m.p[p1]);
  x[p1] = L;
  for (let i = 0; i < n; i++) if (i !== p0 && i !== p1) x[i] = L / 2;
  for (const i of [p0, p1]) fix[i] = fix[i + n] = 1;
  cg(sparse(2 * n, rows), new Float64Array(2 * n), x, fix, 1e-9, 12000);
  // ARAP
  const wt = cot.map((c) => c.map((w) => Math.max(w, 1e-3)));
  const lr = Array.from({ length: n }, () => new Map<number, number>());
  m.t.forEach((t, ti) => {
    for (let k = 0; k < 3; k++) {
      const [i, j, w] = [t[(k + 1) % 3], t[(k + 2) % 3], wt[ti][k]];
      for (const [a, b] of [[i, j], [j, i]]) (lr[a].set(a, (lr[a].get(a) ?? 0) + w), lr[a].set(b, (lr[a].get(b) ?? 0) - w));
    }
  });
  const S = sparse(n, lr);
  const X = [x.slice(0, n), x.slice(n)];
  // měřítko startu na stejný obsah
  const area3 = loc.reduce((s, { q }) => s + (q[1][0] * q[2][1]) / 2, 0);
  const area2 = Math.abs(m.t.reduce((s, [a, b, c]) => s + ((X[0][b] - X[0][a]) * (X[1][c] - X[1][a]) - (X[0][c] - X[0][a]) * (X[1][b] - X[1][a])) / 2, 0));
  const sc = Math.sqrt(area3 / (area2 || 1));
  for (const q of X) for (let i = 0; i < n; i++) q[i] *= sc;
  const pin = new Uint8Array(n);
  pin[p0] = 1;
  let last = Infinity;
  for (let it = 0; it < iters; it++) {
    const B = [new Float64Array(n), new Float64Array(n)];
    let E = 0;
    m.t.forEach((t, ti) => {
      const q = loc[ti].q;
      let [c, s] = [0, 0];
      for (let k = 0; k < 3; k++) {
        const [a, b] = [(k + 1) % 3, (k + 2) % 3];
        const [ex, ey] = [q[b][0] - q[a][0], q[b][1] - q[a][1]];
        const [fx, fy] = [X[0][t[b]] - X[0][t[a]], X[1][t[b]] - X[1][t[a]]];
        c += wt[ti][k] * (ex * fx + ey * fy);
        s += wt[ti][k] * (ex * fy - ey * fx);
      }
      const l = Math.hypot(c, s) || 1;
      (c /= l), (s /= l);
      for (let k = 0; k < 3; k++) {
        const [a, b] = [(k + 1) % 3, (k + 2) % 3];
        const [ex, ey] = [q[b][0] - q[a][0], q[b][1] - q[a][1]];
        const [rx, ry] = [c * ex - s * ey, s * ex + c * ey];
        const w = wt[ti][k];
        E += w * ((X[0][t[b]] - X[0][t[a]] - rx) ** 2 + (X[1][t[b]] - X[1][t[a]] - ry) ** 2);
        (B[0][t[b]] += w * rx), (B[1][t[b]] += w * ry), (B[0][t[a]] -= w * rx), (B[1][t[a]] -= w * ry);
      }
    });
    if (E < 1e-10 * area3 || (it > 10 && Math.abs(last - E) < 1e-6 * last)) break;
    last = E;
    cg(S, B[0], X[0], pin, 1e-4, 500);
    cg(S, B[1], X[1], pin, 1e-4, 500);
  }
  const uv = m.p.map((_, i): Vec2 => [X[0][i], X[1][i]]);
  // Metrika „rovný plech → tvar“ (2×2 v souřadnicích rozvinu) zprůměrovaná přes sousední trojúhelníky podle obsahu: sám
  // trojúhelník může být úzká jehla, u které by protažení napříč ukazovalo jen chybu sítě. Hlavní protažení = odmocniny vl. čísel.
  const strain = new Float64Array(m.t.length);
  let acc = new Float64Array(4 * n);
  m.t.forEach((t, ti) => {
    const q = loc[ti].q;
    const [U, V, W] = t.map((i) => uv[i]);
    const [a, c, b, d] = [V[0] - U[0], V[1] - U[1], W[0] - U[0], W[1] - U[1]]; // sloupce (a, c), (b, d)
    const det = a * d - b * c;
    if (Math.abs(det) < 1e-12) return;
    // K = Q · P⁻¹ (rozvin → místní souřadnice v prostoru)
    const k11 = (q[1][0] * d - q[2][0] * c) / det;
    const k12 = (-q[1][0] * b + q[2][0] * a) / det;
    const k21 = (-q[2][1] * c) / det;
    const k22 = (q[2][1] * a) / det;
    const w = Math.abs(det);
    const M = [k11 * k11 + k21 * k21, k11 * k12 + k21 * k22, k12 * k12 + k22 * k22];
    for (const i of t) for (let k = 0; k < 4; k++) acc[4 * i + k] += k < 3 ? w * M[k] : w;
  });
  // druhý průchod přes sousedy: jeden vrchol mezi jehlami by jinak nadsadil hlášené maximum
  for (let pass = 0; pass < 1; pass++) {
    const next = new Float64Array(4 * n);
    for (const t of m.t) for (let k = 0; k < 4; k++) {
      const s = acc[4 * t[0] + k] + acc[4 * t[1] + k] + acc[4 * t[2] + k];
      for (const i of t) next[4 * i + k] += s;
    }
    acc = next;
  }
  let [mx, mn] = [0, 0];
  const eig = (A: number, B: number, C: number): [number, number] => {
    const h = Math.hypot((A - C) / 2, B);
    return [Math.sqrt(Math.max(0, (A + C) / 2 + h)) - 1, Math.sqrt(Math.max(0, (A + C) / 2 - h)) - 1];
  };
  for (let i = 0; i < n; i++) {
    const w = acc[4 * i + 3];
    if (!w) continue;
    const [up, dn] = eig(acc[4 * i] / w, acc[4 * i + 1] / w, acc[4 * i + 2] / w);
    (mx = Math.max(mx, up)), (mn = Math.min(mn, dn));
  }
  m.t.forEach((t, ti) => {
    const s = [0, 1, 2, 3].map((k) => t.reduce((x, i) => x + acc[4 * i + k], 0));
    const [up, dn] = s[3] ? eig(s[0] / s[3], s[1] / s[3], s[2] / s[3]) : [0, 0];
    strain[ti] = Math.abs(up) > Math.abs(dn) ? up : dn;
  });

  return { uv, strain, max: mx, min: mn };
}

/** zploštění souvislé sítě; uzavřený pás (trubka z více ploch) se sám rozřízne, když to rozvin zlepší */
export function flattenMesh(m0: Mesh, iters = 200): FlatMesh {
  const m = improve(m0);
  const loops = boundary(m);
  if (!loops.length) err(tr("Rozvin plochy: vybraná plocha je úplně uzavřená a do roviny rozložit nejde – vyberte jen její část, nebo použijte tvar Koule či Váza (dílky)."));
  const edges = new Set(m.t.flatMap(([a, b, c]) => [[a, b], [b, c], [c, a]].map(([i, j]) => (i < j ? `${i},${j}` : `${j},${i}`))));
  if (m.p.length - edges.size + m.t.length !== 2 - loops.length) err(tr("Rozvin plochy: vybrané plochy dohromady tvoří tvar s uchem (jako prstenec) – vyberte je po částech."));
  const run = (q: Mesh, cut: boolean): FlatMesh => ({ ...flattenDisc(q, iters), mesh: q, loops: boundary(q), cut });
  let best = run(m, false);
  if (loops.length > 1 && Math.max(best.max, -best.min) > 0.01) {
    const len = (l: number[]) => l.reduce((s, v, i) => s + v3.dist(m.p[v], m.p[l[(i + 1) % l.length]]), 0);
    const [A, B] = [...loops].sort((a, b) => len(b) - len(a));
    const c = run(cutBetween(m, A, B), true);
    if (Math.max(c.max, -c.min) < 0.7 * Math.max(best.max, -best.min)) best = c;
  }
  // zrcadlově otočený výsledek (pohled z líce zůstává)
  const sgn = best.mesh.t.reduce((s, [a, b, c]) => s + (best.uv[b][0] - best.uv[a][0]) * (best.uv[c][1] - best.uv[a][1]) - (best.uv[c][0] - best.uv[a][0]) * (best.uv[b][1] - best.uv[a][1]), 0);
  if (sgn < 0) best.uv = best.uv.map(([x, y]): Vec2 => [-x, y]);
  return best;
}
