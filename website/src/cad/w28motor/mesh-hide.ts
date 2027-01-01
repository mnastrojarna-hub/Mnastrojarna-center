/**
 * Vlna 28 (MO28, výkres skříně motoru): rychlý průmět dílu s mnoha průniky oblých ploch (válcová nebo kuželová skříň
 * s řadou příčných děr). Hrany i obrysy dává jádro přesně za setiny sekundy, ale výpočet jejich zakrytí (HLRBRep `Hide`)
 * u pohledu přesně v ose porovnává splývající průnikové křivky a trvá desítky sekund na pohled – skříň s 22 otvory a 80
 * dírami výkres nedokončila ani za 5 minut. Tady zakrytí rozhodne jemná síť tělesa; geometrie čar zůstává přesná.
 */
import * as r from "replicad";
import { fastBounds } from "../fastbox";
import type { Cam } from "../drawing";
import type { Vec2, Vec3 } from "../types";
import { arcsToPaths, polyPath } from "../w27velky/edge-paths";
import { plainMesh, type PlainMesh } from "../w28rychlost/plain-mesh";
import { visibilityNodes } from "../w28vykresy2/crossings";
import { edgePoints, edgeReader } from "./edge-points";
import { freeFaces, freeOutlines, isFree, outlineMissing, surfaceNormal, type FreeFace, type OutlinePt } from "./free-outline";

const QUADRIC = /^(?:CYLINDRE|CYLINDER|CONE|SPHERE|TORUS)$/;
/** tvarovaná plocha (stěna profilového žebra); s kuželem nebo válcem dělá stejně drahé průniky */
const FREE = /^(?:BSPLINE_SURFACE|BEZIER_SURFACE|EXTRUSION_SURFACE|REVOLUTION_SURFACE)$/;
/** od tolika průnikových křivek na oblých plochách je přesný výpočet pomalý (8 děr = 16 křivek ≈ 5 s na pohled) */
const MANY = 16;
/**
 * LT28-19 (vahadlo podvozku): stejně drahé jsou i dva velké křížené válce – průnik je jedna křivka o stovkách řídicích bodů
 * a pohled v ose jich porovnává několik přes sebe (trubka Ø240 s nábojem Ø300: 9 až 12 s na pohled, ze sítě 0,04 s).
 */
const POLES = 60_000;
// práh je součet druhých mocnin počtu bodů: porovnává se každý úsek s každým, čtyři malé díry jádro zvládne samo
/** počet řídicích bodů křivky hrany */
function polesOf(e: r.Edge): number {
  if (!/BSPLINE/.test(String(e.geomType))) return 0;
  const oc = r.getOC() as unknown as { BRepAdaptor_Curve: new (w: unknown) => { NbPoles(): number; delete(): void } };
  const a = new oc.BRepAdaptor_Curve(e.wrapped);
  try {
    return a.NbPoles();
  } finally {
    a.delete();
  }
}

type Side = { faces: r.Face[] };
/** hrana → plochy, ke kterým patří */
function neighbours(shape: r.Shape3D): { edges: r.Edge[]; of: Side[] } {
  const edges = shape.edges;
  const by = new Map<number, number[]>();
  edges.forEach((e, i) => ((l) => (l ? l.push(i) : by.set(e.hashCode, [i])))(by.get(e.hashCode)));
  const of: Side[] = edges.map(() => ({ faces: [] }));
  for (const f of shape.faces)
    for (const e of f.edges) {
      const i = by.get(e.hashCode)?.find((k) => edges[k].isSame(e));
      if (i !== undefined && !of[i].faces.includes(f)) of[i].faces.push(f);
    }
  return { edges, of };
}

const memo = new WeakMap<object, boolean>();
/** pohled, ve kterém by jádro vynechalo kus obrysu volné plochy (MO28-49) */
export function kernelMissesOutline(shape: r.Shape3D, cam: Cam, kernel?: () => r.Edge[]): boolean {
  const n = misses.get(shape) ?? 0;
  if (n >= SURE) return true;
  const bad = outlineMissing(shape, cam, kernel ?? (() => outlines(shape, cam)));
  misses.set(shape, bad ? n + 1 : -1e9);
  return bad;
}
/** MO28-100: lopatka, které jádro obrys vynechalo v prvních dvou směrech, se na dalších šedesát neptá (vlastní obrys je vždy úplný) */
const SURE = 2;
const misses = new WeakMap<object, number>();
/** MO28-100: dovolená odchylka čar dílu v sestavě (mm) – síť jemnější než list sestavy jen zdržuje */
const loose = new WeakMap<object, number>();
export const allowMeshError = (shape: r.Shape3D, tol: number): void => void (tol > 0 && loose.set(shape, tol));

/** díl, u kterého by přesný výpočet zakrytí trval neúměrně dlouho */
export function wantsMeshHide(shape: r.Shape3D): boolean {
  const hit = memo.get(shape);
  if (hit !== undefined) return hit;
  let n = 0;
  let poles = 0;
  if (shape.edges.some((e) => !/^(?:LINE|CIRCLE)$/.test(String(e.geomType)))) {
    const kind = new Map<r.Face, string>();
    const kindOf = (f: r.Face) => kind.get(f) ?? (kind.set(f, String(f.geomType)), kind.get(f)!);
    const { edges, of } = neighbours(shape);
    edges.forEach((e, i) => {
      if (of[i].faces.length !== 2 || /^(?:LINE|CIRCLE)$/.test(String(e.geomType))) return;
      const kinds = of[i].faces.map(kindOf);
      if (kinds.some((k) => QUADRIC.test(k)) && kinds.every((k) => QUADRIC.test(k) || FREE.test(k))) {
        n++;
        poles += polesOf(e) ** 2;
      }
    });
  }
  const wants = n >= MANY || poles >= POLES;
  memo.set(shape, wants);
  return wants;
}

type P3 = [number, number, number];
/** pracovní pole pohledu: jedno pro všechny pohledy po sobě – nová by do nejbližšího úklidu držela každý pohled zvlášť (stovky MB) */
type Pool = { u32(slot: 0 | 1 | 2, n: number): Uint32Array };
const fresh: Pool = { u32: (_, n) => new Uint32Array(n) };
let points = new Float64Array(0);
let ints = [new Uint32Array(0), new Uint32Array(0), new Uint32Array(0)];
const reused: Pool = {
  u32: (slot, n) => {
    if (ints[slot].length < n) ints[slot] = new Uint32Array(n);
    return ints[slot];
  },
};
/** na konci výkresu a před exportem: sítě a pracovní pole se při dalším výkresu spočítají znovu */
export function dropMeshHide(): void {
  points = new Float64Array(0);
  ints = [new Uint32Array(0), new Uint32Array(0), new Uint32Array(0)];
  meshes = new WeakMap();
}
/** trojúhelníky sítě v souřadnicích pohledu (u vpravo, v dolů, z k pozorovateli) a dotaz, zda bod leží za plochou */
export function maskOf(v: ArrayLike<number>, t: ArrayLike<number>, tol: number, pool: Pool = fresh): (p: P3) => boolean {
  // jen pořadí přivrácených trojúhelníků a mřížka: čtyři miliony trojúhelníků v obyčejných polích držely přes 1 GB (VE28-10).
  // Rovina se počítá až pro trojúhelník, do kterého bod v pohledu padne.
  const at = pool.u32(0, Math.floor(t.length / 3));
  /** nejbližší výška trojúhelníku k pozorovateli */
  const tops = pool.u32(2, Math.floor(t.length / 3));
  const top = new Float32Array(tops.buffer, tops.byteOffset, tops.length);
  let m = 0;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  /** normála trojúhelníku a, b, c krát dvojnásobek plochy */
  const n: P3 = [0, 0, 0];
  const normal = (a: number, b: number, c: number) => {
    n[0] = (v[b + 1] - v[a + 1]) * (v[c + 2] - v[a + 2]) - (v[b + 2] - v[a + 2]) * (v[c + 1] - v[a + 1]);
    n[1] = (v[b + 2] - v[a + 2]) * (v[c] - v[a]) - (v[b] - v[a]) * (v[c + 2] - v[a + 2]);
    n[2] = (v[b] - v[a]) * (v[c + 1] - v[a + 1]) - (v[b + 1] - v[a + 1]) * (v[c] - v[a]);
    return Math.hypot(n[0], n[1], n[2]);
  };
  for (let k = 0; k + 2 < t.length; k += 3) {
    const [a, b, c] = [3 * t[k], 3 * t[k + 1], 3 * t[k + 2]];
    const len = normal(a, b, c);
    // zakrývají jen plochy přivrácené k pozorovateli: plocha viděná z hrany ne, a odvrácená (rub tělesa) by těsně u obrysu
    // zakryla obrys sám; co je za rubem, je vždy i za některou přivrácenou plochou
    // (v míří dolů, proto má přivrácený trojúhelník v pohledu opačný smysl)
    if (!(len > 1e-12) || n[2] > -1e-6 * len) continue;
    top[m] = Math.max(v[a + 2], v[b + 2], v[c + 2]);
    at[m++] = k;
    for (const i of [a, b, c]) {
      x0 = Math.min(x0, v[i]);
      x1 = Math.max(x1, v[i]);
      y0 = Math.min(y0, v[i + 1]);
      y1 = Math.max(y1, v[i + 1]);
    }
  }
  const side = Math.max(x1 - x0, y1 - y0, 1e-9);
  const N = Math.max(8, Math.min(800, Math.ceil(Math.sqrt(m))));
  const step = (side * 1.0001 + 4 * tol) / N;
  const [ox, oy] = [x0 - 2 * tol, y0 - 2 * tol];
  const cell = (q: number, o: number) => Math.max(0, Math.min(N - 1, Math.floor((q - o) / step)));
  const lat = 1.5 * tol;
  /** políčka trojúhelníku k: sloupce i0…i1, řádky j0…j1 */
  const each = (f: (c: number, k: number) => void) => {
    for (let k = 0; k < m; k++) {
      const [a, b, c] = [3 * t[at[k]], 3 * t[at[k] + 1], 3 * t[at[k] + 2]];
      const [i0, i1] = [cell(Math.min(v[a], v[b], v[c]) - lat, ox), cell(Math.max(v[a], v[b], v[c]) + lat, ox)];
      const [j0, j1] = [cell(Math.min(v[a + 1], v[b + 1], v[c + 1]) - lat, oy), cell(Math.max(v[a + 1], v[b + 1], v[c + 1]) + lat, oy)];
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) f(j * N + i, k);
    }
  };
  const from = new Uint32Array(N * N + 1);
  each((c) => from[c + 1]++);
  for (let c = 0; c < N * N; c++) from[c + 1] += from[c];
  const bins = pool.u32(1, from[N * N]);
  const next = from.slice();
  each((c, k) => void (bins[next[c]++] = k));
  // rovina trojúhelníku protažená přes sousední dílek oblé plochy je od ní až 3× dál než odchylka sítě
  const back = 4.5 * tol + 1e-4;
  // VE28-16: políčko se při prvním dotazu seřadí od nejbližšího trojúhelníku. Trojúhelník, který celý leží za bodem, ho nezakryje:
  // rovina ho i s přesahem `lat` převýší nejvýš o 1,5 odchylky, a zakrytí chce 4,5. Viditelný bod tak neprochází celé políčko
  // (sestava se 45 lopatkami: desítky tisíc trojúhelníků na políčko, list 10 minut).
  const sorted = new Uint8Array(N * N);
  const slack = 1e-3 + 1e-6 * side;
  // MO28-96: dotaz proběhne statisíckrát a políčko má stovky trojúhelníků – bez polí na jedno použití (úklid paměti trval vteřiny)
  /** bod leží vně strany p → q o víc než `lat` */
  const outside = (p: number, q: number, x: number, y: number): boolean => {
    const dx = v[q] - v[p];
    const dy = v[q + 1] - v[p + 1];
    const s = dx * (y - v[p + 1]) - dy * (x - v[p]);
    return s < 0 && s * s > lat * lat * (dx * dx + dy * dy);
  };
  return (pt) => {
    const x = pt[0];
    const y = pt[1];
    const z = pt[2];
    const here = cell(y, oy) * N + cell(x, ox);
    if (!sorted[here]) {
      sorted[here] = 1;
      bins.subarray(from[here], from[here + 1]).sort((p, q) => top[q] - top[p]);
    }
    for (let i = from[here]; i < from[here + 1]; i++) {
      if (top[bins[i]] < z - slack) return false;
      const k = at[bins[i]];
      // vrcholy v pořadí a, c, b – v pohledu pak má přivrácený trojúhelník kladný smysl
      const a = 3 * t[k];
      const c = 3 * t[k + 2];
      const b = 3 * t[k + 1];
      if (outside(a, c, x, y) || outside(c, b, x, y) || outside(b, a, x, y)) continue;
      const s = -1 / normal(a, b, c);
      const d = (n[0] * v[a] + n[1] * v[a + 1] + n[2] * v[a + 2]) * s;
      // bod musí být za rovinou trojúhelníku dál, než je odchylka sítě – hrana na své vlastní ploše se nezakryje
      if (d - (n[0] * s * x + n[1] * s * y + n[2] * s * z) > back) return true;
    }
    return false;
  };
}

type Curve = { pt: (t: number) => P3; n: number; smooth: boolean; /** hrana na válci viděném v jeho ose: střed a poloměr v pohledu */ rim?: Rim; /** v prostoru kružnice – oblouk i z krátkého úseku */ circle: boolean; /** obrys volné plochy (lomená čára po síti): normála plochy v pohledu */ side?: (t: number) => P3 };
type Rim = { c: Vec2; r: number };
export type HidePaths = { visible: string[]; hidden: string[]; tangent: string[] };

type Fine = { size: number; tol: number; loose: boolean; m: PlainMesh; free: FreeFace[]; /** obrysy volných ploch podle směru – pohled z opačné strany má tytéž */ lines: Map<string, OutlinePt[][]> };
let meshes = new WeakMap<object, Fine>();
/** jemná síť pro zakrytí – jedna pro všechny pohledy tělesa */
function fineMesh(shape: r.Shape3D): Fine {
  const old = meshes.get(shape);
  if (old) return old;
  const [lo, hi] = fastBounds(shape);
  const size = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  const fineTol = Math.max(0.004, Math.min(0.06, size / 40_000));
  const tol = Math.max(fineTol, loose.get(shape) ?? 0);
  const rough = tol > fineTol;
  // síť na kopii: jemná síť by jinak zůstala na tělese a změnila by STL i náhled
  const copy = r.deserializeShape(shape.serialize()) as r.Shape3D;
  const m = plainMesh(copy, tol, rough ? 0.3 : 0.2);
  const free = freeFaces(copy);
  copy.delete();
  const out: Fine = { size, tol, loose: rough, m, free, lines: new Map() };
  meshes.set(shape, out);
  return out;
}

/** obrysy pro směr `d`; protější lopatka kola se dívá přesně opačně a obrys má tentýž */
function outlinesOf(f: Fine, d: Vec3): OutlinePt[][] {
  const key = (s: number) => d.map((x) => Math.round(x * s * 1e9) + 0).join();
  const hit = f.lines.get(key(1)) ?? f.lines.get(key(-1));
  if (hit) return hit;
  // na listu sestavy stačí obrys po hranách sítě: od plochy je nejvýš o dovolenou odchylku
  const l = freeOutlines(f.free, d, !f.loose);
  f.lines.set(key(1), l);
  return l;
}

/** průmět tělesa: přesné hrany a obrysy, zakrytí podle sítě; cesty SVG jako u `splitPaths` */
export function meshHide(shape: r.Shape3D, cam: Cam): HidePaths {
  /** objekty jádra, které drží jen tento výpočet (MO28-55) */
  const held: (() => void)[] = [];
  try {
    return hidePaths(shape, cam, (free) => held.push(free));
  } finally {
    held.forEach((free) => free());
  }
}
function hidePaths(shape: r.Shape3D, cam: Cam, hold: (free: () => void) => unknown): HidePaths {
  const up: Vec3 = [cam.d[1] * cam.x[2] - cam.d[2] * cam.x[1], cam.d[2] * cam.x[0] - cam.d[0] * cam.x[2], cam.d[0] * cam.x[1] - cam.d[1] * cam.x[0]];
  const view = (x: number, y: number, z: number): P3 => [cam.x[0] * x + cam.x[1] * y + cam.x[2] * z, -(up[0] * x + up[1] * y + up[2] * z), cam.d[0] * x + cam.d[1] * y + cam.d[2] * z];
  const fine = fineMesh(shape);
  const { size, tol, m, free } = fine;
  const size3 = m.vertices.length;
  if (points.length < size3) points = new Float64Array(size3);
  const v = points;
  for (let i = 0; i < size3; i += 3) v.set(view(m.vertices[i], m.vertices[i + 1], m.vertices[i + 2]), i);
  const masked = maskOf(v, m.triangles, tol, reused);

  const curves: Curve[] = [];
  const rims = new Map<r.Face, Rim | null>();
  const rimOf = (faces: r.Face[]): Rim | undefined => {
    for (const f of faces) {
      if (!rims.has(f)) rims.set(f, endOnCylinder(f, cam.d, view));
      const hit = rims.get(f);
      if (hit) return hit;
    }
  };
  const add = (e: r.Edge, smooth: boolean, faces: r.Face[] = []) => {
    const kind = String(e.geomType);
    const c = edgeReader(e);
    hold(c.free);
    const at = (t: number) => view(...c.at(t));
    if (kind === "LINE") {
      const [a, b] = [at(0), at(1)];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 1e-6) return;
      curves.push({ pt: (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], n: Math.max(16, Math.min(400, Math.ceil((len / size) * 400))), smooth, circle: false });
    } else curves.push({ pt: at, n: samples(at, size), smooth, circle: kind === "CIRCLE", rim: kind === "CIRCLE" ? undefined : rimOf(faces) });
  };
  const { edges, of } = neighbours(shape);
  edges.forEach((e, i) => {
    if (of[i].faces.length === 1) {
      // šev plochy se nekreslí – leda když je zároveň jejím obrysem (jádro ho pak mezi obrysy nevrátí)
      const edge = edgePoints(e, [0.13, 0.5, 0.87]).every((q) => ((n) => Math.abs(n.x * cam.d[0] + n.y * cam.d[1] + n.z * cam.d[2]) < 1e-5)(of[i].faces[0].normalAt(q)));
      if (edge) add(e, false);
      return;
    }
    let smooth = false;
    if (of[i].faces.length === 2) {
      const [a, b] = of[i].faces.map((f) => edgeNormal(e, f, 0.37));
      smooth = Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) > 1 - 1e-7;
    }
    add(e, smooth, of[i].faces);
  });
  // obrys volných ploch vlastním výpočtem, ostatních z jádra (MO28-49)
  const rest = free.length ? shape.faces.filter((f) => !isFree(f)) : [];
  if (!free.length || rest.length) for (const e of outlines(free.length ? (r.makeCompound(rest as never) as unknown as r.Shape3D) : shape, cam)) {
    add(e, false);
    hold(() => e.delete());
  }
  for (const full of outlinesOf(fine, cam.d)) {
    // obrys má bod na každé hraně jemné sítě; rovné úseky stačí řídčeji, změny zakrytí dohledají křížení čar
    const l = sparse(full.map((q) => view(...q.p)), tol / 4, size / 300).map((i) => full[i]);
    const along = (p: P3[]) => (t: number) => ((k, x) => [0, 1, 2].map((j) => p[k][j] + (p[k + 1][j] - p[k][j]) * (x - k)) as P3)(Math.min(p.length - 2, Math.floor(t * (p.length - 1))), t * (p.length - 1));
    curves.push({ pt: along(l.map((q) => view(...q.p))), side: along(l.map((q) => view(...q.n))), n: l.length - 1, smooth: false, circle: false });
  }

  const out: Record<keyof HidePaths, { poly: Vec2[][]; arcs: { p: Vec2[]; rad: number }[] }> = { visible: { poly: [], arcs: [] }, hidden: { poly: [], arcs: [] }, tangent: { poly: [], arcs: [] } };
  // dílky dělí i křížení s ostatními čarami – úzké žebro přes dlouhý oblouk nesmí padnout mezi vzorky (MO28-60)
  const nodes = visibilityNodes(curves.map((c) => Array.from({ length: c.n + 1 }, (_, i) => c.pt(i / c.n))), 8 * tol);
  for (const [ci, c] of curves.entries()) {
    // obrys volné plochy leží přesně na obzoru vlastní sítě – rozhoduje bod těsně vedle něj, na té straně, kde plocha není
    const dim = (t: number): boolean => {
      const p = c.pt(t);
      if (!c.side) return masked(p);
      const n = c.side(t);
      return [5 * tol, -5 * tol].every((k) => masked([p[0] + n[0] * k, p[1] + n[1] * k, p[2] + n[2] * k]));
    };
    const pts = Array.from({ length: c.n + 1 }, (_, i) => c.pt(i / c.n));
    // nakloněná kružnice je v pohledu elipsa – její krátký úsek oblouk není
    const round = c.circle && Math.max(...pts.map((q) => q[2])) - Math.min(...pts.map((q) => q[2])) < 1e-4;
    // uzly přesně na hraně zakrývající plochy nerozhodují – viditelnost se měří uprostřed dílků
    const node = nodes[ci];
    const mid = node.slice(1).map((t, i) => (t + node[i]) / 2);
    const dark = mid.map(dim);
    const cuts: { t: number; dark: boolean }[] = [{ t: 0, dark: dark[0] }];
    for (let i = 1; i < mid.length; i++) {
      if (dark[i] === dark[i - 1]) continue;
      let [a, b] = [mid[i - 1], mid[i]];
      for (let k = 0; k < 30; k++) {
        const t = (a + b) / 2;
        if (dim(t) === dark[i]) b = t;
        else a = t;
      }
      cuts.push({ t: (a + b) / 2, dark: dark[i] });
    }
    mend(cuts, (t0, t1) => ((p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]))(c.pt(t0), c.pt(t1)), (c.side ? 20 : 4) * tol);
    cuts.forEach((s, k) => {
      const end = cuts[k + 1]?.t ?? 1;
      const sub = [c.pt(s.t), ...pts.filter((_, i) => i / c.n > s.t + 1e-9 && i / c.n < end - 1e-9), c.pt(end)].map((q): Vec2 => [q[0], q[1]]);
      const to = out[s.dark ? "hidden" : c.smooth ? "tangent" : "visible"];
      if (c.rim && putRim(to, sub, c.rim)) return;
      put(to, c.side ? thin(sub, tol / 4) : sub, round, (u) => c.pt(s.t + (end - s.t) * u));
    });
  }
  const paths = (o: (typeof out)["visible"]) => [...o.poly.map(polyPath), ...arcsToPaths(o.arcs)];
  return { visible: paths(out.visible), hidden: paths(out.hidden), tangent: paths(out.tangent) };
}

/** válec viděný přesně v ose: každá jeho hrana leží v pohledu na kružnici (špička lopatky zabroušená na Ø) */
function endOnCylinder(f: r.Face, d: Vec3, view: (x: number, y: number, z: number) => P3): Rim | null {
  if (!/^CYLIND/.test(String(f.geomType))) return null;
  type Dir = { X(): number; Y(): number; Z(): number };
  const oc = r.getOC() as unknown as { BRepAdaptor_Surface: new (f: unknown, restr: boolean) => { Cylinder(): { Radius(): number; Axis(): { Location(): Dir; Direction(): Dir } }; delete(): void } };
  const ad = new oc.BRepAdaptor_Surface(f.wrapped, false);
  try {
    const cyl = ad.Cylinder();
    const [p, a] = [cyl.Axis().Location(), cyl.Axis().Direction()];
    if (Math.abs(a.X() * d[0] + a.Y() * d[1] + a.Z() * d[2]) < 1 - 1e-10) return null;
    const c = view(p.X(), p.Y(), p.Z());
    return { c: [c[0], c[1]], r: cyl.Radius() };
  } finally {
    ad.delete();
  }
}

/** úsek hrany na kružnici: jeden oblouk od kraje ke kraji, i když hrana běží tam a zpět (obvod špičky); false = nesedí */
function putRim(o: { arcs: { p: Vec2[]; rad: number }[] }, pts: Vec2[], { c, r: rad }: Rim): boolean {
  if (pts.some((q) => Math.abs(Math.hypot(q[0] - c[0], q[1] - c[1]) - rad) > Math.max(2e-3, 2e-6 * rad))) return false;
  const base = Math.atan2(pts[0][1] - c[1], pts[0][0] - c[0]);
  let [lo, hi, at] = [0, 0, 0];
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay, bx, by] = [pts[i - 1][0] - c[0], pts[i - 1][1] - c[1], pts[i][0] - c[0], pts[i][1] - c[1]];
    at += Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
    [lo, hi] = [Math.min(lo, at), Math.max(hi, at)];
  }
  if (hi - lo > 2 * Math.PI - 1e-6 || (hi - lo) * rad < 1e-3) return false;
  const p = [0, 1, 2, 3, 4].map((k): Vec2 => ((a) => [c[0] + rad * Math.cos(a), c[1] + rad * Math.sin(a)])(base + lo + ((hi - lo) * k) / 4));
  // protější hrana téhož válce kreslí tutéž čáru
  if (!o.arcs.some((x) => Math.abs(x.rad - rad) < 1e-6 * rad && [0, 4].every((k) => Math.hypot(x.p[k][0] - p[k][0], x.p[k][1] - p[k][1]) < 1e-3))) o.arcs.push({ p, rad });
  return true;
}

/** normála plochy v bodě hrany přes její křivku v parametrech plochy – promítnutí bodu na volnou plochu se umí splést */
function edgeNormal(e: r.Edge, f: r.Face, s: number): P3 {
  const oc = r.getOC() as unknown as { BRepAdaptor_Curve2d: new (e: unknown, f: unknown) => { FirstParameter(): number; LastParameter(): number; Value(t: number): { X(): number; Y(): number; delete(): void }; delete(): void }; BRepAdaptor_Surface: new (f: unknown, restr: boolean) => { delete(): void }; gp_Pnt: new () => { delete(): void }; gp_Vec: new () => { delete(): void } };
  const c = new oc.BRepAdaptor_Curve2d(e.wrapped, f.wrapped);
  const ad = new oc.BRepAdaptor_Surface(f.wrapped, false);
  const h = [new oc.gp_Pnt(), new oc.gp_Vec(), new oc.gp_Vec()];
  const q = c.Value(c.FirstParameter() + (c.LastParameter() - c.FirstParameter()) * s);
  try {
    return surfaceNormal(ad, h, q.X(), q.Y());
  } finally {
    for (const x of [q, c, ad, ...h]) x.delete();
  }
}

/** kratičké zakryté mezery v obrysu volné plochy dělá jen odchylka sítě */
function mend(cuts: { t: number; dark: boolean }[], len: (a: number, b: number) => number, min: number): void {
  if (cuts.every((c) => c.dark)) return; // celá zakrytá hrana zůstane zakrytá, i když je kratší než mez (hrana paty uvnitř plošiny)
  for (let k = cuts.length - 1; k >= 0; k--) if (cuts[k].dark && len(cuts[k].t, cuts[k + 1]?.t ?? 1) < min) cuts[k].dark = false;
  for (let k = cuts.length - 1; k > 0; k--) if (cuts[k].dark === cuts[k - 1].dark) cuts.splice(k, 1);
}

/** lomená čára bez zbytečných bodů (odchylka nejvýš `tol`) */
function thin(p: Vec2[], tol: number): Vec2[] {
  const keep = new Uint8Array(p.length);
  keep[0] = keep[p.length - 1] = 1;
  const todo: [number, number][] = [[0, p.length - 1]];
  while (todo.length) {
    const [a, b] = todo.pop()!;
    const [dx, dy] = [p[b][0] - p[a][0], p[b][1] - p[a][1]];
    const l = Math.hypot(dx, dy);
    let [far, at] = [tol, -1];
    for (let i = a + 1; i < b; i++) {
      const d = l > 1e-9 ? Math.abs((p[i][0] - p[a][0]) * dy - (p[i][1] - p[a][1]) * dx) / l : Math.hypot(p[i][0] - p[a][0], p[i][1] - p[a][1]);
      if (d > far) [far, at] = [d, i];
    }
    if (at < 0) continue;
    keep[at] = 1;
    todo.push([a, at], [at, b]);
  }
  return p.filter((_, i) => keep[i]);
}

/** pořadí bodů lomené čáry, která se od původní odchýlí nejvýš o `tol` (i v hloubce) a nemá dílek delší než `max` */
export function sparse(p: readonly P3[], tol: number, max: number): number[] {
  const out = [0];
  const far = (a: number, b: number): boolean => {
    const d = [p[b][0] - p[a][0], p[b][1] - p[a][1], p[b][2] - p[a][2]];
    const l2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
    if (l2 > max * max) return true;
    for (let i = a + 1; i < b; i++) {
      const [x, y, z] = [p[i][0] - p[a][0], p[i][1] - p[a][1], p[i][2] - p[a][2]];
      const s = l2 ? Math.max(0, Math.min(1, (x * d[0] + y * d[1] + z * d[2]) / l2)) : 0;
      if ((x - s * d[0]) ** 2 + (y - s * d[1]) ** 2 + (z - s * d[2]) ** 2 > tol * tol) return true;
    }
    return false;
  };
  for (let i = 2; i < p.length; i++) if (far(out[out.length - 1], i)) out.push(i - 1);
  if (p.length > 1) out.push(p.length - 1);
  return out;
}

/** obrysy oblých ploch (kde se plocha odklání od pozorovatele) z jádra, v prostoru – bez výpočtu zakrytí */
function outlines(shape: r.Shape3D, cam: Cam): r.Edge[] {
  const oc = r.getOC() as unknown as Record<string, new (...a: unknown[]) => never> & { BRepLib: { BuildCurves3d(s: unknown): unknown } };
  const algo = new oc.HLRBRep_Algo() as { Add(s: unknown, n: number): void; Projector(p: unknown): void; Update(): void; delete?(): void };
  const proj = new oc.HLRAlgo_Projector(new r.ProjectionCamera([0, 0, 0], cam.d, cam.x).wrapped) as { delete?(): void };
  try {
    algo.Add(shape.wrapped, 0);
    algo.Projector(proj);
    algo.Update();
    const to = new oc.HLRBRep_HLRToShape(algo) as { OutLineVCompound3d(): { IsNull(): boolean; delete(): void }; delete(): void };
    const c = to.OutLineVCompound3d();
    to.delete();
    const whole = c.IsNull() ? null : (r.cast(c as never) as unknown as { edges: r.Edge[]; delete(): void });
    const l = whole?.edges ?? [];
    whole?.delete();
    for (const e of l) oc.BRepLib.BuildCurves3d(e.wrapped);
    return l;
  } finally {
    proj.delete?.();
    algo.delete?.();
  }
}

/** počet dílků křivky: podle celkového stočení (celý oblouk 96) a délky; krátká skoro rovná hranička nepotřebuje stovku bodů */
function samples(at: (t: number) => P3, size: number): number {
  const p = Array.from({ length: 9 }, (_, i) => at(i / 8));
  const d = p.slice(1).map((q, i): P3 => [q[0] - p[i][0], q[1] - p[i][1], q[2] - p[i][2]]);
  const len = d.map((q) => Math.hypot(...q));
  let turn = 0;
  for (let i = 1; i < 8; i++) if (len[i] && len[i - 1]) turn += Math.acos(Math.max(-1, Math.min(1, (d[i][0] * d[i - 1][0] + d[i][1] * d[i - 1][1] + d[i][2] * d[i - 1][2]) / (len[i] * len[i - 1]))));
  const total = len.reduce((a, b) => a + b, 0);
  // devět bodů kruhu ukáže jen 7/8 stočení
  return Math.max(12, Math.min(96, Math.ceil(Math.max((turn * (8 / 7) * 96) / (2 * Math.PI), (total / size) * 300))));
}

/** úsek křivky v pohledu: úsečka, oblouk, nebo lomená čára */
function put(o: { poly: Vec2[][]; arcs: { p: Vec2[]; rad: number }[] }, pts: Vec2[], circle: boolean, at: (u: number) => P3): void {
  const box = [0, 1].map((k) => Math.max(...pts.map((q) => q[k])) - Math.min(...pts.map((q) => q[k])));
  if (Math.hypot(box[0], box[1]) < 1e-4) return;
  // přímka (i kružnice viděná z hrany – kreslí se jednou od kraje ke kraji)
  const a = pts[0];
  const far = pts.reduce((m, q) => (Math.hypot(q[0] - a[0], q[1] - a[1]) > Math.hypot(m[0] - a[0], m[1] - a[1]) ? q : m), a);
  const len = Math.hypot(far[0] - a[0], far[1] - a[1]);
  const [ux, uy] = [(far[0] - a[0]) / len, (far[1] - a[1]) / len];
  if (pts.every((q) => Math.abs((q[0] - a[0]) * uy - (q[1] - a[1]) * ux) < 1e-4)) {
    const along = (q: readonly number[]) => (q[0] - a[0]) * ux + (q[1] - a[1]) * uy;
    const s = pts.map(along);
    const n = pts.length - 1;
    // vrchol oblouku viděného z hrany leží mezi vzorky – dohledá se zlatým řezem
    const end = (sign: number): number => {
      const best = sign * Math.max(...s.map((x) => x * sign));
      const k = s.indexOf(best);
      if (k <= 0 || k >= n) return best;
      let [l, h] = [(k - 1) / n, (k + 1) / n];
      for (let i = 0; i < 40; i++) {
        const [x, y] = [l + (h - l) * 0.382, l + (h - l) * 0.618];
        if (along(at(x)) * sign > along(at(y)) * sign) h = y;
        else l = x;
      }
      return sign * Math.max(best * sign, along(at((l + h) / 2)) * sign);
    };
    const [p, q] = [end(-1), end(1)];
    const same = (l: Vec2[]) => l.length === 2 && [0, 1].some((f) => [p, q].every((t, i) => ((e) => Math.hypot(e[0] - a[0] - ux * t, e[1] - a[1] - uy * t) < 1e-3)(l[f ? 1 - i : i])));
    if (o.poly.some(same)) return; // táž čára z hrany za ní (hrany přesně za sebou)
    return void o.poly.push([[a[0] + ux * p, a[1] + uy * p], [a[0] + ux * q, a[1] + uy * q]]);
  }
  // krátký úsek průnikové křivky se kružnici podobá vždy – smyšlený střed by se pak musel kótovat
  const f = circleOf(pts, circle ? 0 : Math.PI / 2);
  if (!f) return void o.poly.push(pts);
  // po čtvrtinách jako u přesné cesty, smysl kladný
  const n = pts.length - 1;
  const quarter = [0, 1, 2, 3, 4].map((k) => pts[Math.round((k * n) / 4)]);
  o.arcs.push({ p: f.turn > 0 ? quarter : quarter.reverse(), rad: f.r });
}

/** kružnice, na které leží všechny body; null = jiná křivka */
function circleOf(pts: Vec2[], min: number): { r: number; turn: number } | null {
  if (pts.length < 6) return null;
  const n = pts.length - 1;
  const closed = Math.hypot(pts[n][0] - pts[0][0], pts[n][1] - pts[0][1]) < 1e-6;
  const [a, b, c] = [pts[0], pts[Math.round(n / 3)], pts[closed ? Math.round((2 * n) / 3) : n]];
  const k = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (Math.abs(k) < 1e-9) return null;
  const [B, C] = [(b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, (c[0] - a[0]) ** 2 + (c[1] - a[1]) ** 2];
  const [x, y] = [((c[1] - a[1]) * B - (b[1] - a[1]) * C) / (2 * k), ((b[0] - a[0]) * C - (c[0] - a[0]) * B) / (2 * k)];
  const rad = Math.hypot(x, y);
  const tol = Math.max(2e-4, 1e-6 * rad);
  // oba smysly na jedné kružnici (průnik viděný v ose díry tam a zpět) oblouk nejsou
  let turn = 0;
  let sweep = 0;
  for (let i = 0; i < pts.length; i++) {
    if (Math.abs(Math.hypot(pts[i][0] - a[0] - x, pts[i][1] - a[1] - y) - rad) > tol) return null;
    if (!i) continue;
    const z = (pts[i - 1][0] - a[0] - x) * (pts[i][1] - a[1] - y) - (pts[i - 1][1] - a[1] - y) * (pts[i][0] - a[0] - x);
    const s = Math.sign(z);
    sweep += Math.abs(z) / (rad * rad);
    if (s && turn && s !== turn) return null;
    turn ||= s;
  }
  return sweep >= min ? { r: rad, turn } : null;
}
