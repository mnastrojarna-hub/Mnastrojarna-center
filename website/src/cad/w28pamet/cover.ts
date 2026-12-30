/**
 * Vlna 28 (VE28-10): součásti, které v pohledu celé zakrývají jiné. Vnitřek turbíny za skříní (přes tisíc lopatek, každá jinak
 * natočená) se dřív celý promítl a pak zahodil – tady se to pozná předem ze sítí a průmět takové součásti se vůbec nepočítá.
 *
 * Rozhoduje jistota, ne vzorek: přivrácené trojúhelníky zakrývajícího dílu blíž než daná hloubka tvoří souvislou záplatu a počet
 * jejích vrstev se v pohledu mění jen na jejím okraji. Políčko mřížky, kterým žádný okraj neprochází a jehož střed záplata kryje, je
 * proto zakryté celé. Součást se vynechá, jen když jsou zakrytá všechna políčka její obálky; jinak se počítá jako dřív.
 *
 * Souřadnice pohledu: u vpravo, v dolů, z k pozorovateli.
 */
import type { Vec3 } from "../types";

/** síť zakrývajícího dílu a sousedé jeho trojúhelníků přes hrany (0-1, 1-2, 2-0; −1 = okraj) */
export type Net = { t: Uint32Array; near: Int32Array; /** hrana leží na rozhraní dvou ploch tělesa (nebo na okraji) – v průmětu může být čarou */ seam: Uint8Array; /** povrch je uzavřený */ closed: boolean };
export type Item = { lo: Vec3; hi: Vec3; /** odchylka sítě */ tol: number; net: () => Net; /** body v pohledu – platí do dalšího volání */ points: () => Float64Array };

const keyOf = (same: Int32Array, t: Uint32Array, n: number, e: number): number => ((a, b) => Math.min(a, b) * n + Math.max(a, b))(same[t[e]], same[t[e % 3 === 2 ? e - 2 : e + 1]]);
/** sousedé trojúhelníků; body téhož místa na různých plochách tělesa jsou v síti zvlášť, spojí je shodná poloha */
export function netOf(v: ArrayLike<number>, t: Uint32Array): Net {
  const ids = new Map<string, number>();
  const same = new Int32Array(v.length / 3);
  for (let i = 0; i < same.length; i++) {
    const k = `${v[3 * i]},${v[3 * i + 1]},${v[3 * i + 2]}`;
    const id = ids.get(k);
    if (id === undefined) ids.set(k, i);
    same[i] = id ?? i;
  }
  const n = same.length;
  const near = new Int32Array(t.length).fill(-1);
  const seam = new Uint8Array(t.length).fill(1);
  // hrana → první trojúhelník; −1 = spárovaná; NaN = dotýká se jí víc stěn (dvě plochy na sobě) – souseda pak nemá nikdo
  const first = new Map<number, number>();
  const sum = new Map<number, number>();
  const other = new Map<number, number>();
  for (let e = 0; e < t.length; e++) {
    const [a, b] = [same[t[e]], same[t[e % 3 === 2 ? e - 2 : e + 1]]];
    if (a === b) continue;
    const k = Math.min(a, b) * n + Math.max(a, b);
    const s = (sum.get(k) ?? 0) + (a < b ? 1 : -1);
    if (s) sum.set(k, s);
    else sum.delete(k);
    const o = first.get(k);
    if (o === undefined) first.set(k, e);
    else if (o >= 0 && !s) {
      first.set(k, -1);
      other.set(k, e);
      near[e] = Math.floor(o / 3);
      near[o] = Math.floor(e / 3);
      if (t[e] === t[o % 3 === 2 ? o - 2 : o + 1] && t[o] === t[e % 3 === 2 ? e - 2 : e + 1]) seam[e] = seam[o] = 0;
    } else {
      if (o === -1) {
        const x = other.get(k)!;
        const y = [0, 1, 2].map((q) => 3 * near[x] + q).find((q) => near[q] === Math.floor(x / 3) && keyOf(same, t, n, q) === k)!;
        near[x] = near[y] = -1;
        seam[x] = seam[y] = 1;
      }
      first.set(k, NaN);
    }
  }
  return { t, near, seam, closed: !sum.size };
}

/** úsečky sítě, ze kterých můžou v pohledu být čáry: hrany mezi plochami a obrys (x1, y1, x2, y2 za sebou) */
export function lineEdges({ t, near, seam }: Net, P: Float64Array): Float64Array {
  const n = t.length / 3;
  const front = new Uint8Array(n);
  for (let k = 0; k < n; k++) {
    const [a, b, c] = [3 * t[3 * k], 3 * t[3 * k + 1], 3 * t[3 * k + 2]];
    front[k] = (P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[b + 1] - P[a + 1]) * (P[c] - P[a]) < 0 ? 1 : 0;
  }
  const out: number[] = [];
  for (let e = 0; e < t.length; e++) {
    const o = near[e];
    const mine = front[Math.floor(e / 3)];
    if (!seam[e] && front[o] === mine) continue;
    // dvojice trojúhelníků dá hranu jednou
    if (o >= 0 && (front[o] === mine ? o < Math.floor(e / 3) : !mine)) continue;
    const [a, b] = [3 * t[e], 3 * t[e % 3 === 2 ? e - 2 : e + 1]];
    out.push(P[a], P[a + 1], P[b], P[b + 1]);
  }
  return Float64Array.from(out);
}

/** bok příruby viděný z hrany: zaokrouhlení bodů sítě ho o vlásek odvrátí; záplata se jím přerušit nesmí (posun je pod odchylkou sítě) */
function sideways(P: Float64Array, a: number, b: number, c: number, area: number): boolean {
  const [ux, uy, uz, wx, wy, wz] = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2], P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
  return area < 1e-3 * Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, area);
}
/**
 * Kolmá stěna patří do záplaty jen tam, kde sousedí s přivrácenou plochou. Osazení uvnitř skříně, které spojuje dvě odvrácené
 * plochy, by jinak samo bylo „záplatou“ a jeho hrany by přerušily souvislý plášť před ním.
 */
function dropWalls(kind: Int8Array, near: Int32Array): void {
  const keep: number[] = [];
  const open: number[] = [];
  for (let k = 0; k < kind.length; k++) {
    if (kind[k]) continue;
    const next = [0, 1, 2].map((e) => (near[3 * k + e] < 0 ? -1 : kind[near[3 * k + e]]));
    if (next.includes(1)) keep.push(k);
    else if (next.includes(-1)) kind[k] = -2;
    else open.push(k);
  }
  const wait = new Set(open);
  while (keep.length) {
    const k = keep.pop()!;
    for (let e = 0; e < 3; e++) if (wait.delete(near[3 * k + e])) keep.push(near[3 * k + e]);
  }
  for (const k of wait) kind[k] = -2;
}

/** souvislé záplaty s podstatnou plochou – každá zakrývá sama za sebe (vnitřní osazení nepřeruší vnější plášť) */
function patches(kind: Int8Array, near: Int32Array, areas: Float64Array, least: number): number[][] {
  const done = new Uint8Array(kind.length);
  const out: number[][] = [];
  for (let k0 = 0; k0 < kind.length; k0++) {
    if (done[k0] || kind[k0] !== 1) continue;
    done[k0] = 1;
    const l = [k0];
    let size = 0;
    for (let i = 0; i < l.length; i++) {
      const k = l[i];
      size -= kind[k] ? areas[k] / 2 : 0;
      for (let e = 3 * k; e < 3 * k + 3; e++) {
        const q = near[e];
        if (q >= 0 && !done[q] && kind[q] >= 0) done[q] = l.push(q) && 1;
      }
    }
    if (size >= least) out.push(l);
  }
  return out;
}

const GRID = 320;
const LEVELS = 30;
/** zakrývat mohou jen díly od této části plochy pohledu, nejvýš tolik největších */
const SHARE = 0.004;
const MOST = 48;

/** 1 = součást je v pohledu celá zakrytá jinými */
export function hiddenItems(list: readonly Item[]): Uint8Array {
  const out = new Uint8Array(list.length);
  const span = (k: number): [number, number] => list.reduce(([a, b], o): [number, number] => [Math.min(a, o.lo[k]), Math.max(b, o.hi[k])], [Infinity, -Infinity]);
  const [[x0, x1], [y0, y1], [z0, z1]] = [span(0), span(1), span(2)];
  const step = Math.max(x1 - x0, y1 - y0) / GRID;
  if (list.length < 2 || !(step > 0) || !(z1 > z0)) return out;
  const [nx, ny] = [Math.floor((x1 - x0) / step) + 1, Math.floor((y1 - y0) / step) + 1];
  const cx = (x: number) => Math.max(0, Math.min(nx - 1, Math.floor((x - x0) / step)));
  const cy = (y: number) => Math.max(0, Math.min(ny - 1, Math.floor((y - y0) / step)));
  const dz = (z1 - z0) / LEVELS;
  /** úrovně k = 0…LEVELS−1 (hloubka z0 + k·dz), které leží pod `z`, jako bity */
  const under = (z: number): number => {
    const n = Math.floor((z - z0) / dz) + 1;
    return n <= 0 ? 0 : n >= LEVELS ? 2 ** LEVELS - 1 : 2 ** n - 1;
  };
  /** políčko je celé zakryté součástkou blíž než úroveň k */
  const covered = new Int32Array(nx * ny);
  const mid = new Int32Array(nx * ny);
  const edge = new Int32Array(nx * ny);
  const size = (o: Item) => (o.hi[0] - o.lo[0]) * (o.hi[1] - o.lo[1]);
  const all = (x1 - x0) * (y1 - y0);
  const big = list.map((o, i) => [size(o), i] as const).filter(([s]) => s >= SHARE * all).sort((a, b) => b[0] - a[0]).slice(0, MOST);
  for (const [, i] of big) {
    const o = list[i];
    const { t, near } = o.net();
    const P = o.points();
    const n = t.length / 3;
    // záplata úrovně k = přivrácený povrch nad hloubkou z0 + k·dz; kolmé trojúhelníky (boky přírub) ji spojují
    const kind = new Int8Array(n); // 1 přivrácený, 0 kolmý, −1 odvrácený
    const pad = 2 * o.tol + 1e-6;
    /** políčka, kterými prochází úsečka (i s odchylkou sítě) */
    const block = (ax: number, ay: number, bx: number, by: number, bits: number) => {
      const [j0, j1] = [cy(Math.min(ay, by) - pad), cy(Math.max(ay, by) + pad)];
      const [i0, i1] = [cx(Math.min(ax, bx) - pad), cx(Math.max(ax, bx) + pad)];
      const [dx, dy] = [bx - ax, by - ay];
      const reach = (step / 2) * (Math.abs(dx) + Math.abs(dy)) + pad * Math.hypot(dx, dy);
      for (let j = j0; j <= j1; j++)
        for (let q = i0; q <= i1; q++) if (Math.abs(dx * (y0 + (j + 0.5) * step - ay) - dy * (x0 + (q + 0.5) * step - ax)) <= reach) edge[j * nx + q] |= bits;
    };
    const areas = new Float64Array(n);
    for (let k = 0; k < n; k++) {
      const [a, b, c] = [3 * t[3 * k], 3 * t[3 * k + 1], 3 * t[3 * k + 2]];
      // v míří dolů: přivrácený trojúhelník má v pohledu opačný smysl
      const area = (areas[k] = (P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[b + 1] - P[a + 1]) * (P[c] - P[a]));
      kind[k] = area > 1e-9 && !sideways(P, a, b, c, area) ? -1 : area > -1e-9 || sideways(P, a, b, c, -area) ? 0 : 1;
    }
    dropWalls(kind, near);
    for (const patch of patches(kind, near, areas, (SHARE / 2) * all)) {
      mid.fill(0);
      edge.fill(0);
      for (const k of patch) {
        const [a, b, c] = [3 * t[3 * k], 3 * t[3 * k + 1], 3 * t[3 * k + 2]];
        const area = areas[k];
        const [ax, ay, bx, by, ex, ey] = [P[a], P[a + 1], P[b], P[b + 1], P[c], P[c + 1]];
        const [az, bz, ez] = [P[a + 2] - o.tol, P[b + 2] - o.tol, P[c + 2] - o.tol];
        // okraj záplaty tam, kde povrch klesá pod úroveň
        const [low, high] = [under(Math.min(az, bz, ez)), under(Math.max(az, bz, ez))];
        for (let bits = high & ~low; bits; bits &= bits - 1) {
          const level = 31 - Math.clz32(bits & -bits);
          const z = z0 + level * dz;
          const s: number[] = [];
          for (const [px, py, pz, qx, qy, qz] of [[ax, ay, az, bx, by, bz], [bx, by, bz, ex, ey, ez], [ex, ey, ez, ax, ay, az]]) if (pz >= z !== qz >= z) s.push(px + ((qx - px) * (z - pz)) / (qz - pz), py + ((qy - py) * (z - pz)) / (qz - pz));
          if (s.length === 4) block(s[0], s[1], s[2], s[3], 1 << level);
        }
        if (!high || kind[k] < 1) continue;
        const [j0, j1] = [cy(Math.min(ay, by, ey) - step / 2), cy(Math.max(ay, by, ey) + step / 2)];
        const [i0, i1] = [cx(Math.min(ax, bx, ex) - step / 2), cx(Math.max(ax, bx, ex) + step / 2)];
        for (let j = j0; j <= j1; j++)
          for (let q = i0; q <= i1; q++) {
            const [mx, my] = [x0 + (q + 0.5) * step, y0 + (j + 0.5) * step];
            const [we, wa, wb] = [(bx - ax) * (my - ay) - (by - ay) * (mx - ax), (ex - bx) * (my - by) - (ey - by) * (mx - bx), (ax - ex) * (my - ey) - (ay - ey) * (mx - ex)];
            // střed na společné hraně patří oběma
            if (we > 1e-9 || wa > 1e-9 || wb > 1e-9) continue;
            mid[j * nx + q] |= under((wa * az + wb * bz + we * ez) / area);
          }
      }
      // okraj záplaty na hraně s odvrácenou plochou (nebo bez souseda)
      for (const k of patch) for (let e = 3 * k; e < 3 * k + 3; e++) {
        if (near[e] >= 0 && kind[near[e]] >= 0) continue;
        const [a, b] = [3 * t[e], 3 * t[e % 3 === 2 ? e - 2 : e + 1]];
        const bits = under(Math.max(P[a + 2], P[b + 2]) - o.tol);
        if (bits) block(P[a], P[a + 1], P[b], P[b + 1], bits);
      }
      for (let c = 0; c < covered.length; c++) covered[c] |= mid[c] & ~edge[c];
    }
  }
  if (!big.length) return out;
  list.forEach((o, i) => {
    const pad = 2 * o.tol + 0.05;
    const level = Math.ceil((o.hi[2] + pad - z0) / dz);
    if (level < 0 || level >= LEVELS) return;
    const bit = 1 << level;
    const [i0, i1, j0, j1] = [cx(o.lo[0] - pad), cx(o.hi[0] + pad), cy(o.lo[1] - pad), cy(o.hi[1] + pad)];
    for (let j = j0; j <= j1; j++) for (let q = i0; q <= i1; q++) if (!(covered[j * nx + q] & bit)) return;
    out[i] = 1;
  });
  return out;
}
