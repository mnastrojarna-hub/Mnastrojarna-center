/**
 * Hrubá fáze kolizí a vůle dvojice dílů (vlna 24, kolo 9 – RES8-XB-VYKON): sítě obou dílů s mezí odchylky od přesných ploch,
 * strom obalových kvádrů (BVH) nad trojúhelníky a nejmenší vzdálenost sítí ve vzájemné poloze dílů – čisté funkce bez jádra
 * OpenCascade (běží ve vlákně jádra i v testech).
 *
 * Proč: přesný průnik (BRepAlgoAPI_Common) i přesná vzdálenost (BRepExtrema) šneku a šnekového kola (24 a 336 ploch B-spline)
 * trvají v každé poloze pohybové studie 25–30 s, přestože se díly nikde neprotínají (vůle v zubech setiny mm). Sítě s ověřenou
 * mezí odchylky to rozhodnou v milisekundách:
 *
 *  - každý bod přesné plochy leží nejvýš `err` od sítě a naopak (síť z jádra s lineární odchylkou δ: `err` = 2·δ + tolerance
 *    tvaru + zaokrouhlení souřadnic) → skutečná vzdálenost ploch ≥ vzdálenost sítí − errA − errB;
 *  - plochy jsou od sebe dál než součet mezí, a přesto se tělesa mohou překrývat jen tak, že jedno leží celé uvnitř druhého
 *    (každá souvislá skořepina leží celá vně, nebo celá uvnitř druhého tělesa) → bod každé skořepiny se otestuje paprsky;
 *  - obojí platí → průnik je prázdný (objem 0, kolize není) a vzdálenost je nejméně `lb` – jinak rozhodne přesný výpočet jako dřív.
 *
 * Síť tedy nikdy nerozhoduje o kolizi, jen ji vylučuje tam, kde je mezera prokazatelně větší než nepřesnost sítí.
 */

export type Vec3 = [number, number, number];

export type PairMesh = {
  /** souřadnice vrcholů (x, y, z) */
  pos: Float64Array;
  /** trojúhelníky (indexy vrcholů) v pořadí listů stromu */
  tri: Uint32Array;
  /** obalové kvádry uzlů (min / max, 3 čísla na uzel) */
  lo: Float64Array;
  hi: Float64Array;
  /** vnitřní uzel: potomci; list: −1 */
  left: Int32Array;
  right: Int32Array;
  /** list: první trojúhelník a počet */
  start: Int32Array;
  count: Int32Array;
  nodes: number;
  /** jeden vrchol každé souvislé části sítě (skořepiny) – test „celé uvnitř druhého tělesa“ */
  seeds: Uint32Array;
  /** mez odchylky sítě od přesných ploch [mm] */
  err: number;
  /** obálka sítě */
  box: [Vec3, Vec3];
  triangles: number;
};

const LEAF = 4;

/* ───────────────────────── stavba ───────────────────────── */

/** quickselect: pořadí `ord[lo..hi)` tak, aby na místě `k` byl prvek s k-tou nejmenší hodnotou `key` */
function select(ord: Uint32Array, key: Float64Array, lo: number, hi: number, k: number): void {
  let l = lo;
  let r = hi - 1;
  while (r > l) {
    const pv = key[ord[(l + r) >> 1]];
    let i = l;
    let j = r;
    while (i <= j) {
      while (key[ord[i]] < pv) i++;
      while (key[ord[j]] > pv) j--;
      if (i <= j) {
        const t = ord[i];
        ord[i] = ord[j];
        ord[j] = t;
        i++;
        j--;
      }
    }
    if (k <= j) r = j;
    else if (k >= i) l = i;
    else return;
  }
}

/**
 * Síť pro hrubou fázi: vrcholy (x, y, z), trojúhelníky (indexy) a mez odchylky od přesných ploch. Degenerované trojúhelníky
 * (dva stejné vrcholy) se vynechají. Souvislé části se určí podle shodné polohy vrcholů (plochy sítě z jádra mají vlastní vrcholy,
 * společné hrany ale tytéž body).
 */
export function buildPairMesh(vertices: ArrayLike<number>, triangles: ArrayLike<number>, err: number): PairMesh {
  const nv = Math.floor(vertices.length / 3);
  const pos = new Float64Array(nv * 3);
  for (let i = 0; i < nv * 3; i++) pos[i] = vertices[i];
  const all = Math.floor(triangles.length / 3);
  const keep: number[] = [];
  for (let t = 0; t < all; t++) {
    const a = triangles[t * 3];
    const b = triangles[t * 3 + 1];
    const c = triangles[t * 3 + 2];
    if (a === b || b === c || a === c || a >= nv || b >= nv || c >= nv) continue;
    keep.push(t);
  }
  const n = keep.length;
  const cx = new Float64Array(n);
  const cy = new Float64Array(n);
  const cz = new Float64Array(n);
  const tri0 = new Uint32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const t = keep[i];
    for (let k = 0; k < 3; k++) tri0[i * 3 + k] = triangles[t * 3 + k];
    const a = tri0[i * 3] * 3;
    const b = tri0[i * 3 + 1] * 3;
    const c = tri0[i * 3 + 2] * 3;
    cx[i] = (pos[a] + pos[b] + pos[c]) / 3;
    cy[i] = (pos[a + 1] + pos[b + 1] + pos[c + 1]) / 3;
    cz[i] = (pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3;
  }
  const ord = new Uint32Array(n);
  for (let i = 0; i < n; i++) ord[i] = i;
  const cap = Math.max(1, n);
  const lo = new Float64Array(cap * 3);
  const hi = new Float64Array(cap * 3);
  const left = new Int32Array(cap);
  const right = new Int32Array(cap);
  const start = new Int32Array(cap);
  const count = new Int32Array(cap);
  let nodes = 0;
  const keys = [cx, cy, cz];
  // uzly do hloubky (zásobník rozsahů); potomci se zapisují, až se uzel rozdělí
  const stack: [number, number, number][] = [];
  const newNode = (s: number, e: number): number => {
    const id = nodes++;
    left[id] = -1;
    right[id] = -1;
    start[id] = s;
    count[id] = e - s;
    stack.push([id, s, e]);
    return id;
  };
  if (n) newNode(0, n);
  while (stack.length) {
    const [id, s, e] = stack.pop()!;
    // obálka trojúhelníků uzlu
    let x0 = Infinity;
    let y0 = Infinity;
    let z0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    let z1 = -Infinity;
    let c0 = Infinity;
    let c1 = -Infinity;
    let d0 = Infinity;
    let d1 = -Infinity;
    let e0 = Infinity;
    let e1 = -Infinity;
    for (let i = s; i < e; i++) {
      const t = ord[i];
      for (let k = 0; k < 3; k++) {
        const v = tri0[t * 3 + k] * 3;
        const x = pos[v];
        const y = pos[v + 1];
        const z = pos[v + 2];
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
        if (z < z0) z0 = z;
        if (z > z1) z1 = z;
      }
      if (cx[t] < c0) c0 = cx[t];
      if (cx[t] > c1) c1 = cx[t];
      if (cy[t] < d0) d0 = cy[t];
      if (cy[t] > d1) d1 = cy[t];
      if (cz[t] < e0) e0 = cz[t];
      if (cz[t] > e1) e1 = cz[t];
    }
    lo[id * 3] = x0;
    lo[id * 3 + 1] = y0;
    lo[id * 3 + 2] = z0;
    hi[id * 3] = x1;
    hi[id * 3 + 1] = y1;
    hi[id * 3 + 2] = z1;
    if (e - s <= LEAF) continue;
    // dělení podle těžišť v nejdelší ose (medián)
    const ex = c1 - c0;
    const ey = d1 - d0;
    const ez = e1 - e0;
    const ax = ex >= ey && ex >= ez ? 0 : ey >= ez ? 1 : 2;
    const mid = (s + e) >> 1;
    select(ord, keys[ax], s, e, mid);
    left[id] = newNode(s, mid);
    right[id] = newNode(mid, e);
  }
  // trojúhelníky v pořadí listů
  const tri = new Uint32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) tri[i * 3 + k] = tri0[ord[i] * 3 + k];
  const box: [Vec3, Vec3] = n
    ? [
        [lo[0], lo[1], lo[2]],
        [hi[0], hi[1], hi[2]],
      ]
    : [
        [0, 0, 0],
        [0, 0, 0],
      ];
  return {
    pos,
    tri,
    lo: lo.slice(0, nodes * 3),
    hi: hi.slice(0, nodes * 3),
    left: left.slice(0, nodes),
    right: right.slice(0, nodes),
    start: start.slice(0, nodes),
    count: count.slice(0, nodes),
    nodes,
    seeds: componentSeeds(pos, tri),
    err,
    box,
    triangles: n,
  };
}

/** jeden vrchol každé souvislé části (vrcholy se stejnou polohou = tentýž bod) */
function componentSeeds(pos: Float64Array, tri: Uint32Array): Uint32Array {
  const nv = pos.length / 3;
  const parent = new Int32Array(nv);
  for (let i = 0; i < nv; i++) parent[i] = i;
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const join = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };
  const used = new Uint8Array(nv);
  for (let t = 0; t < tri.length; t += 3) {
    used[tri[t]] = used[tri[t + 1]] = used[tri[t + 2]] = 1;
    join(tri[t], tri[t + 1]);
    join(tri[t + 1], tri[t + 2]);
  }
  // sloučení vrcholů ve stejné poloze (hrana mezi dvěma plochami sítě)
  const same = new Map<string, number>();
  for (let i = 0; i < nv; i++) {
    if (!used[i]) continue;
    const k = `${pos[i * 3]},${pos[i * 3 + 1]},${pos[i * 3 + 2]}`;
    const j = same.get(k);
    if (j === undefined) same.set(k, i);
    else join(i, j);
  }
  const seen = new Set<number>();
  const out: number[] = [];
  for (let i = 0; i < nv; i++) {
    if (!used[i]) continue;
    const r = find(i);
    if (seen.has(r)) continue;
    seen.add(r);
    out.push(i);
  }
  return Uint32Array.from(out);
}

/* ───────────────────────── geometrie trojúhelníků ───────────────────────── */

/** nejbližší bod úsečky P0P1 k úsečce Q0Q1 – čtverec vzdálenosti (Ericson 5.1.9) */
function segSeg2(p: Float64Array, i0: number, i1: number, j0: number, j1: number): number {
  const d1x = p[i1] - p[i0];
  const d1y = p[i1 + 1] - p[i0 + 1];
  const d1z = p[i1 + 2] - p[i0 + 2];
  const d2x = p[j1] - p[j0];
  const d2y = p[j1 + 1] - p[j0 + 1];
  const d2z = p[j1 + 2] - p[j0 + 2];
  const rx = p[i0] - p[j0];
  const ry = p[i0 + 1] - p[j0 + 1];
  const rz = p[i0 + 2] - p[j0 + 2];
  const a = d1x * d1x + d1y * d1y + d1z * d1z;
  const e = d2x * d2x + d2y * d2y + d2z * d2z;
  const f = d2x * rx + d2y * ry + d2z * rz;
  let s: number;
  let t: number;
  if (a <= 1e-30 && e <= 1e-30) {
    s = 0;
    t = 0;
  } else if (a <= 1e-30) {
    s = 0;
    t = Math.min(1, Math.max(0, f / e));
  } else {
    const c = d1x * rx + d1y * ry + d1z * rz;
    if (e <= 1e-30) {
      t = 0;
      s = Math.min(1, Math.max(0, -c / a));
    } else {
      const b = d1x * d2x + d1y * d2y + d1z * d2z;
      const den = a * e - b * b;
      s = den > 1e-30 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0;
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = Math.min(1, Math.max(0, -c / a));
      } else if (t > 1) {
        t = 1;
        s = Math.min(1, Math.max(0, (b - c) / a));
      }
    }
  }
  const x = rx + d1x * s - d2x * t;
  const y = ry + d1y * s - d2y * t;
  const z = rz + d1z * s - d2z * t;
  return x * x + y * y + z * z;
}

/** čtverec vzdálenosti bodu P od trojúhelníku ABC (Ericson 5.1.5) */
function ptTri2(p: Float64Array, ip: number, ia: number, ib: number, ic: number): number {
  const ax = p[ia];
  const ay = p[ia + 1];
  const az = p[ia + 2];
  const abx = p[ib] - ax;
  const aby = p[ib + 1] - ay;
  const abz = p[ib + 2] - az;
  const acx = p[ic] - ax;
  const acy = p[ic + 1] - ay;
  const acz = p[ic + 2] - az;
  const apx = p[ip] - ax;
  const apy = p[ip + 1] - ay;
  const apz = p[ip + 2] - az;
  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  let qx: number;
  let qy: number;
  let qz: number;
  if (d1 <= 0 && d2 <= 0) {
    qx = ax;
    qy = ay;
    qz = az;
  } else {
    const bpx = p[ip] - p[ib];
    const bpy = p[ip + 1] - p[ib + 1];
    const bpz = p[ip + 2] - p[ib + 2];
    const d3 = abx * bpx + aby * bpy + abz * bpz;
    const d4 = acx * bpx + acy * bpy + acz * bpz;
    const cpx = p[ip] - p[ic];
    const cpy = p[ip + 1] - p[ic + 1];
    const cpz = p[ip + 2] - p[ic + 2];
    const d5 = abx * cpx + aby * cpy + abz * cpz;
    const d6 = acx * cpx + acy * cpy + acz * cpz;
    const vc = d1 * d4 - d3 * d2;
    const vb = d5 * d2 - d1 * d6;
    const va = d3 * d6 - d5 * d4;
    if (d3 >= 0 && d4 <= d3) {
      qx = p[ib];
      qy = p[ib + 1];
      qz = p[ib + 2];
    } else if (vc <= 0 && d1 >= 0 && d3 <= 0) {
      const v = d1 / (d1 - d3);
      qx = ax + abx * v;
      qy = ay + aby * v;
      qz = az + abz * v;
    } else if (d6 >= 0 && d5 <= d6) {
      qx = p[ic];
      qy = p[ic + 1];
      qz = p[ic + 2];
    } else if (vb <= 0 && d2 >= 0 && d6 <= 0) {
      const w = d2 / (d2 - d6);
      qx = ax + acx * w;
      qy = ay + acy * w;
      qz = az + acz * w;
    } else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
      const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
      qx = p[ib] + (p[ic] - p[ib]) * w;
      qy = p[ib + 1] + (p[ic + 1] - p[ib + 1]) * w;
      qz = p[ib + 2] + (p[ic + 2] - p[ib + 2]) * w;
    } else {
      const den = 1 / (va + vb + vc);
      const v = vb * den;
      const w = vc * den;
      qx = ax + abx * v + acx * w;
      qy = ay + aby * v + acy * w;
      qz = az + abz * v + acz * w;
    }
  }
  const x = p[ip] - qx;
  const y = p[ip + 1] - qy;
  const z = p[ip + 2] - qz;
  return x * x + y * y + z * z;
}

/** protne úsečka PQ trojúhelník ABC (mimo jeho rovinu)? (Möller–Trumbore pro úsečku) */
function segHitsTri(p: Float64Array, ip: number, iq: number, ia: number, ib: number, ic: number): boolean {
  const e1x = p[ib] - p[ia];
  const e1y = p[ib + 1] - p[ia + 1];
  const e1z = p[ib + 2] - p[ia + 2];
  const e2x = p[ic] - p[ia];
  const e2y = p[ic + 1] - p[ia + 1];
  const e2z = p[ic + 2] - p[ia + 2];
  const dx = p[iq] - p[ip];
  const dy = p[iq + 1] - p[ip + 1];
  const dz = p[iq + 2] - p[ip + 2];
  const hx = dy * e2z - dz * e2y;
  const hy = dz * e2x - dx * e2z;
  const hz = dx * e2y - dy * e2x;
  const det = e1x * hx + e1y * hy + e1z * hz;
  if (Math.abs(det) < 1e-30) return false;
  const f = 1 / det;
  const sx = p[ip] - p[ia];
  const sy = p[ip + 1] - p[ia + 1];
  const sz = p[ip + 2] - p[ia + 2];
  const u = f * (sx * hx + sy * hy + sz * hz);
  if (u < 0 || u > 1) return false;
  const qx = sy * e1z - sz * e1y;
  const qy = sz * e1x - sx * e1z;
  const qz = sx * e1y - sy * e1x;
  const v = f * (dx * qx + dy * qy + dz * qz);
  if (v < 0 || u + v > 1) return false;
  const t = f * (e2x * qx + e2y * qy + e2z * qz);
  return t >= 0 && t <= 1;
}

/**
 * Čtverec vzdálenosti dvou trojúhelníků (vrcholy v `p` na indexech 0, 3, 6 a 9, 12, 15): průnik = 0, jinak nejmenší z 6 vzdáleností
 * vrchol–trojúhelník a 9 vzdáleností hrana–hrana (pro trojúhelníky, které se neprotínají, je to přesná vzdálenost).
 */
export function triTri2(p: Float64Array): number {
  const A = [0, 3, 6];
  const B = [9, 12, 15];
  for (let i = 0; i < 3; i++) {
    if (segHitsTri(p, A[i], A[(i + 1) % 3], 9, 12, 15)) return 0;
    if (segHitsTri(p, B[i], B[(i + 1) % 3], 0, 3, 6)) return 0;
  }
  let best = Infinity;
  for (let i = 0; i < 3; i++) {
    const a = ptTri2(p, A[i], 9, 12, 15);
    if (a < best) best = a;
    const b = ptTri2(p, B[i], 0, 3, 6);
    if (b < best) best = b;
  }
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) {
      const d = segSeg2(p, A[i], A[(i + 1) % 3], B[j], B[(j + 1) % 3]);
      if (d < best) best = d;
    }
  return best;
}

/* ───────────────────────── vzdálenost sítí ───────────────────────── */

/**
 * Poloha B v souřadnicích A: 12 čísel [R po řádcích (9), posun (3)] – stejný tvar jako zaokrouhlená A⁻¹·B z `relOf`
 * (asm-kernel.ts), se kterou počítá přesný průnik.
 */
export type RelM = ArrayLike<number>;

const scratch = new Float64Array(18);
/** počty posledních výpočtů (měření) */
export const distStats = { pairs: 0, tris: 0 };
/** obálky uzlů B v souřadnicích A (sdílené mezi voláními – výpočet je synchronní) a značka „spočteno v tomto volání“ */
let bufC = new Float64Array(0);
let bufH = new Float64Array(0);
let bufStamp = new Uint32Array(0);
let stampNow = 0;

/**
 * Nejmenší vzdálenost sítí A a B (B v poloze `m` vůči A), větvení a ořezávání po dvojicích uzlů stromů. `stopBelow`: jakmile je
 * nalezená vzdálenost ≤ `stopBelow`, výpočet skončí (stačí vědět, že je menší) – vrácená hodnota je pak jen horní mez.
 */
export function meshDistance(A: PairMesh, B: PairMesh, m: RelM, stopBelow = -1): number {
  if (!A.triangles || !B.triangles) return Infinity;
  const R0 = m[0];
  const R1 = m[1];
  const R2 = m[2];
  const R3 = m[3];
  const R4 = m[4];
  const R5 = m[5];
  const R6 = m[6];
  const R7 = m[7];
  const R8 = m[8];
  const T0 = m[9];
  const T1 = m[10];
  const T2 = m[11];
  const A0 = Math.abs(R0);
  const A1 = Math.abs(R1);
  const A2 = Math.abs(R2);
  const A3 = Math.abs(R3);
  const A4 = Math.abs(R4);
  const A5 = Math.abs(R5);
  const A6 = Math.abs(R6);
  const A7 = Math.abs(R7);
  const A8 = Math.abs(R8);
  // obálky uzlů B v souřadnicích A (střed a poloviční rozměry přes |R|), počítané až při první návštěvě
  const nb = B.nodes;
  if (bufC.length < nb * 3) {
    bufC = new Float64Array(nb * 3);
    bufH = new Float64Array(nb * 3);
    bufStamp = new Uint32Array(nb);
    stampNow = 0;
  }
  const bc = bufC;
  const bh = bufH;
  const done = bufStamp;
  if (++stampNow === 0xffffffff) {
    done.fill(0);
    stampNow = 1;
  }
  const prep = (j: number) => {
    if (done[j] === stampNow) return;
    done[j] = stampNow;
    const j3 = j * 3;
    const cx = (B.lo[j3] + B.hi[j3]) / 2;
    const cy = (B.lo[j3 + 1] + B.hi[j3 + 1]) / 2;
    const cz = (B.lo[j3 + 2] + B.hi[j3 + 2]) / 2;
    const hx = (B.hi[j3] - B.lo[j3]) / 2;
    const hy = (B.hi[j3 + 1] - B.lo[j3 + 1]) / 2;
    const hz = (B.hi[j3 + 2] - B.lo[j3 + 2]) / 2;
    bc[j3] = R0 * cx + R1 * cy + R2 * cz + T0;
    bc[j3 + 1] = R3 * cx + R4 * cy + R5 * cz + T1;
    bc[j3 + 2] = R6 * cx + R7 * cy + R8 * cz + T2;
    bh[j3] = A0 * hx + A1 * hy + A2 * hz;
    bh[j3 + 1] = A3 * hx + A4 * hy + A5 * hz;
    bh[j3 + 2] = A6 * hx + A7 * hy + A8 * hz;
  };
  const box2 = (i: number, j: number): number => {
    prep(j);
    const i3 = i * 3;
    const j3 = j * 3;
    let s = 0;
    for (let k = 0; k < 3; k++) {
      const ac = (A.lo[i3 + k] + A.hi[i3 + k]) / 2;
      const ah = (A.hi[i3 + k] - A.lo[i3 + k]) / 2;
      const g = Math.abs(ac - bc[j3 + k]) - ah - bh[j3 + k];
      if (g > 0) s += g * g;
    }
    return s;
  };
  const size = (lo: Float64Array, hi: Float64Array, i: number) => hi[i * 3] - lo[i * 3] + (hi[i * 3 + 1] - lo[i * 3 + 1]) + (hi[i * 3 + 2] - lo[i * 3 + 2]);
  const stop2 = stopBelow >= 0 ? stopBelow * stopBelow : -1;
  let best2 = Infinity;
  let sa = new Int32Array(256);
  let sb = new Int32Array(256);
  let sd = new Float64Array(256);
  let sp = 0;
  const push = (i: number, j: number, d: number) => {
    if (sp === sa.length) {
      const na = new Int32Array(sp * 2);
      na.set(sa);
      sa = na;
      const nb2 = new Int32Array(sp * 2);
      nb2.set(sb);
      sb = nb2;
      const nd = new Float64Array(sp * 2);
      nd.set(sd);
      sd = nd;
    }
    sa[sp] = i;
    sb[sp] = j;
    sd[sp] = d;
    sp++;
  };
  push(0, 0, box2(0, 0));
  const P = scratch;
  while (sp > 0) {
    sp--;
    distStats.pairs++;
    const i = sa[sp];
    const j = sb[sp];
    if (sd[sp] >= best2) continue;
    const leafA = A.left[i] < 0;
    const leafB = B.left[j] < 0;
    if (leafA && leafB) {
      const ea = A.start[i] + A.count[i];
      const eb = B.start[j] + B.count[j];
      for (let tb = B.start[j]; tb < eb; tb++) {
        // trojúhelník B v souřadnicích A
        for (let k = 0; k < 3; k++) {
          const v = B.tri[tb * 3 + k] * 3;
          const x = B.pos[v];
          const y = B.pos[v + 1];
          const z = B.pos[v + 2];
          P[9 + k * 3] = R0 * x + R1 * y + R2 * z + T0;
          P[10 + k * 3] = R3 * x + R4 * y + R5 * z + T1;
          P[11 + k * 3] = R6 * x + R7 * y + R8 * z + T2;
        }
        // obálka trojúhelníku B (rychlé vyřazení dvojic trojúhelníků dál než dosavadní minimum)
        const bx0 = Math.min(P[9], P[12], P[15]);
        const bx1 = Math.max(P[9], P[12], P[15]);
        const by0 = Math.min(P[10], P[13], P[16]);
        const by1 = Math.max(P[10], P[13], P[16]);
        const bz0 = Math.min(P[11], P[14], P[17]);
        const bz1 = Math.max(P[11], P[14], P[17]);
        for (let ta = A.start[i]; ta < ea; ta++) {
          for (let k = 0; k < 3; k++) {
            const v = A.tri[ta * 3 + k] * 3;
            P[k * 3] = A.pos[v];
            P[k * 3 + 1] = A.pos[v + 1];
            P[k * 3 + 2] = A.pos[v + 2];
          }
          const gx = Math.max(0, Math.min(P[0], P[3], P[6]) - bx1, bx0 - Math.max(P[0], P[3], P[6]));
          const gy = Math.max(0, Math.min(P[1], P[4], P[7]) - by1, by0 - Math.max(P[1], P[4], P[7]));
          const gz = Math.max(0, Math.min(P[2], P[5], P[8]) - bz1, bz0 - Math.max(P[2], P[5], P[8]));
          if (gx * gx + gy * gy + gz * gz >= best2) continue;
          distStats.tris++;
          const d = triTri2(P);
          if (d < best2) {
            best2 = d;
            if (best2 <= stop2) return Math.sqrt(best2);
          }
        }
      }
      continue;
    }
    // rozdělí se větší uzel (list se nedělí); bližší potomek se zpracuje první
    if (leafB || (!leafA && size(A.lo, A.hi, i) >= size(B.lo, B.hi, j))) {
      const c1 = A.left[i];
      const c2 = A.right[i];
      const d1 = box2(c1, j);
      const d2 = box2(c2, j);
      if (d1 <= d2) {
        if (d2 < best2) push(c2, j, d2);
        if (d1 < best2) push(c1, j, d1);
      } else {
        if (d1 < best2) push(c1, j, d1);
        if (d2 < best2) push(c2, j, d2);
      }
    } else {
      const c1 = B.left[j];
      const c2 = B.right[j];
      const d1 = box2(i, c1);
      const d2 = box2(i, c2);
      if (d1 <= d2) {
        if (d2 < best2) push(i, c2, d2);
        if (d1 < best2) push(i, c1, d1);
      } else {
        if (d1 < best2) push(i, c1, d1);
        if (d2 < best2) push(i, c2, d2);
      }
    }
  }
  return Math.sqrt(best2);
}

/* ───────────────────────── bod uvnitř sítě ───────────────────────── */

/** tři pevné směry paprsků (obecné – rovnoběžnost s osami ani úhlopříčkami kvádrů nehrozí) */
const RAYS: Vec3[] = [
  [0.5257311121191336, 0.6881909602355868, 0.5],
  [-0.7071067811865476, 0.3090169943749474, 0.6360679774997897],
  [0.2357022603955158, -0.8164965809277261, 0.527046276694730],
].map((d) => {
  const l = Math.hypot(d[0], d[1], d[2]);
  return [d[0] / l, d[1] / l, d[2] / l] as Vec3;
});

/** počet průsečíků paprsku z bodu `o` ve směru `d` se sítí (sudý = vně); null = paprsek trefil hranu / vrchol (nerozhodnuto) */
function rayCrossings(M: PairMesh, o: Vec3, d: Vec3): number | null {
  const inv = [1 / d[0], 1 / d[1], 1 / d[2]];
  const stack: number[] = [0];
  let n = 0;
  while (stack.length) {
    const i = stack.pop()!;
    // paprsek × kvádr (slab)
    let t0 = 0;
    let t1 = Infinity;
    for (let k = 0; k < 3; k++) {
      let a = (M.lo[i * 3 + k] - o[k]) * inv[k];
      let b = (M.hi[i * 3 + k] - o[k]) * inv[k];
      if (a > b) [a, b] = [b, a];
      if (a > t0) t0 = a;
      if (b < t1) t1 = b;
      if (t0 > t1) break;
    }
    if (t0 > t1) continue;
    if (M.left[i] >= 0) {
      stack.push(M.left[i], M.right[i]);
      continue;
    }
    const e = M.start[i] + M.count[i];
    for (let t = M.start[i]; t < e; t++) {
      const a = M.tri[t * 3] * 3;
      const b = M.tri[t * 3 + 1] * 3;
      const c = M.tri[t * 3 + 2] * 3;
      const e1x = M.pos[b] - M.pos[a];
      const e1y = M.pos[b + 1] - M.pos[a + 1];
      const e1z = M.pos[b + 2] - M.pos[a + 2];
      const e2x = M.pos[c] - M.pos[a];
      const e2y = M.pos[c + 1] - M.pos[a + 1];
      const e2z = M.pos[c + 2] - M.pos[a + 2];
      const hx = d[1] * e2z - d[2] * e2y;
      const hy = d[2] * e2x - d[0] * e2z;
      const hz = d[0] * e2y - d[1] * e2x;
      const det = e1x * hx + e1y * hy + e1z * hz;
      const scale = Math.hypot(e1x, e1y, e1z) * Math.hypot(e2x, e2y, e2z);
      if (Math.abs(det) <= 1e-12 * scale) continue; // paprsek v rovině trojúhelníku – hrany zachytí sousední trojúhelníky
      const f = 1 / det;
      const sx = o[0] - M.pos[a];
      const sy = o[1] - M.pos[a + 1];
      const sz = o[2] - M.pos[a + 2];
      const u = f * (sx * hx + sy * hy + sz * hz);
      if (u < -1e-9 || u > 1 + 1e-9) continue;
      const qx = sy * e1z - sz * e1y;
      const qy = sz * e1x - sx * e1z;
      const qz = sx * e1y - sy * e1x;
      const v = f * (d[0] * qx + d[1] * qy + d[2] * qz);
      if (v < -1e-9 || u + v > 1 + 1e-9) continue;
      const tt = f * (e2x * qx + e2y * qy + e2z * qz);
      if (tt <= 0) continue;
      // zásah blízko hrany nebo vrcholu – počet by mohl být dvojitý nebo žádný
      if (u < 1e-9 || v < 1e-9 || u + v > 1 - 1e-9) return null;
      n++;
    }
  }
  return n;
}

/**
 * Leží bod uvnitř uzavřené sítě? Většina ze tří paprsků (lichý počet průsečíků = uvnitř); null = nerozhodnuto (paprsky trefily
 * hrany, síť není uzavřená tak, aby se paprsky shodly).
 */
export function pointInside(M: PairMesh, p: Vec3): boolean | null {
  if (p[0] < M.box[0][0] || p[1] < M.box[0][1] || p[2] < M.box[0][2] || p[0] > M.box[1][0] || p[1] > M.box[1][1] || p[2] > M.box[1][2]) return false;
  let ins = 0;
  let outs = 0;
  for (const d of RAYS) {
    const n = rayCrossings(M, p, d);
    if (n === null) continue;
    if (n % 2) ins++;
    else outs++;
  }
  if (ins >= 2 && outs === 0) return true;
  if (outs >= 2 && ins === 0) return false;
  return null;
}

/* ───────────────────────── rozhodnutí dvojice ───────────────────────── */

/** výsledek hrubé fáze: `separated` = tělesa se prokazatelně neprotínají, skutečná vzdálenost ploch je nejméně `lb` */
export type MeshGap = { separated: boolean; d: number; lb: number };

/**
 * Rozhodnutí hrubé fáze pro tělesa A a B (B v poloze `m` vůči A): sítě dál než součet mezí odchylek a žádná souvislá část
 * jednoho tělesa uvnitř druhého → `separated` (průnik prázdný, vzdálenost ≥ `lb`). Jinak `separated: false` – rozhodne přesný
 * výpočet.
 */
export function meshGap(A: PairMesh, B: PairMesh, m: RelM): MeshGap {
  const margin = A.err + B.err;
  const d = meshDistance(A, B, m, margin);
  if (!(d > margin)) return { separated: false, d, lb: 0 };
  // celé uvnitř: bod každé souvislé části B v A, bod každé části A v B
  const R = [m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8]];
  const t = [m[9], m[10], m[11]];
  for (const s of B.seeds) {
    const x = B.pos[s * 3];
    const y = B.pos[s * 3 + 1];
    const z = B.pos[s * 3 + 2];
    const p: Vec3 = [R[0] * x + R[1] * y + R[2] * z + t[0], R[3] * x + R[4] * y + R[5] * z + t[1], R[6] * x + R[7] * y + R[8] * z + t[2]];
    if (pointInside(A, p) !== false) return { separated: false, d, lb: 0 };
  }
  for (const s of A.seeds) {
    const x = A.pos[s * 3] - t[0];
    const y = A.pos[s * 3 + 1] - t[1];
    const z = A.pos[s * 3 + 2] - t[2];
    // Rᵀ · (p − t)
    const q: Vec3 = [R[0] * x + R[3] * y + R[6] * z, R[1] * x + R[4] * y + R[7] * z, R[2] * x + R[5] * y + R[8] * z];
    if (pointInside(B, q) !== false) return { separated: false, d, lb: 0 };
  }
  return { separated: true, d, lb: d - margin };
}
