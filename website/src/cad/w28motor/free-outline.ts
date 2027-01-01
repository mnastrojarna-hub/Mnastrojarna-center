/**
 * Vlna 28 (MO28-49): obrys volných ploch (lopatky, výlisky). Jádro (`Contap_Contour`) u ploch proložených mnoha křivkami obrys
 * těsně u ostrého zaoblení nenajde a nic neohlásí – list lopatky pak neměl náběžnou hranu. Tady se obrys najde na síti plochy
 * jako místo, kde normála přechází přes kolmici ke směru pohledu, a každý bod se dohledá přesně na ploše.
 */
import * as r from "replicad";
import { fastBounds } from "../fastbox";
import type { Cam } from "../drawing";
import type { Vec2, Vec3 } from "../types";
import { edgeSteps } from "./edge-points";

/* eslint-disable @typescript-eslint/no-explicit-any */
type OC = any;

export const isFree = (f: r.Face): boolean => /BSPLINE|BEZIER|OFFSET|EXTRUSION|REVOLUTION|OTHER/.test(String(f.geomType));

/** síť jedné volné plochy: parametry, jednotkové normály a polohy uzlů, trojúhelníky */
export type FreeFace = { ad: OC; uv: Float64Array; n: Float64Array; t: Uint32Array; /** uzly v prostoru */ p: Float64Array };

export const surfaceNormal = (ad: OC, h: OC[], u: number, v: number): Vec3 => {
  ad.D1(u, v, h[0], h[1], h[2]);
  const [a, b] = [h[1], h[2]].map((w) => [w.X(), w.Y(), w.Z()]);
  const n: Vec3 = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const l = Math.hypot(...n);
  return l > 1e-14 ? [n[0] / l, n[1] / l, n[2] / l] : [0, 0, 0];
};
const tools = (oc: OC): OC[] => [new oc.gp_Pnt(), new oc.gp_Vec(), new oc.gp_Vec()];

/** síť plochy v jejích parametrech; null = plocha síť nemá */
function faceNet(f: r.Face): { uv: Float64Array; t: Uint32Array } | null {
  const oc = r.getOC() as OC;
  const loc = new oc.TopLoc_Location();
  const m = oc.BRep_Tool.Triangulation(f.wrapped, loc, 0);
  loc.delete();
  if (!m || m.IsNull?.() || !m.HasUVNodes()) return null;
  const uv = new Float64Array(2 * (m.NbNodes() as number));
  for (let i = 0; i < uv.length / 2; i++) {
    const q = m.UVNode(i + 1);
    uv.set([q.X(), q.Y()], 2 * i);
    q.delete();
  }
  const t = new Uint32Array(3 * (m.NbTriangles() as number));
  for (let i = 0; i < t.length / 3; i++) {
    const q = m.Triangle(i + 1);
    for (let k = 0; k < 3; k++) t[3 * i + k] = q.Value(k + 1) - 1;
    q.delete();
  }
  return { uv, t };
}

/** normály plochy (v její poloze) v uzlech sítě */
function onFace(f: r.Face, { uv, t }: { uv: Float64Array; t: Uint32Array }, h: OC[]): FreeFace {
  const ad = new (r.getOC() as OC).BRepAdaptor_Surface(f.wrapped, false);
  const n = new Float64Array((3 * uv.length) / 2);
  const p = new Float64Array(n.length);
  for (let i = 0; i < uv.length / 2; i++) {
    n.set(surfaceNormal(ad, h, uv[2 * i], uv[2 * i + 1]), 3 * i);
    p.set([h[0].X(), h[0].Y(), h[0].Z()], 3 * i);
  }
  return { ad, uv, n, t, p };
}

/** volné plochy z tělesa, které už má síť */
export function freeFaces(meshed: r.Shape3D): FreeFace[] {
  const oc = r.getOC() as OC;
  const h = tools(oc);
  const id = new oc.TopLoc_Location();
  // VE28-16: plocha opakovaného dílu se vyčte z jádra jednou, v dalších polohách se body a normály jen natočí
  const kinds = new Map<number, { own: r.Face; net: FreeFace | null }[]>();
  const out = meshed.faces.filter(isFree).flatMap((f) => {
    const own = r.cast((f.wrapped as Topo).Located(id, false)) as unknown as r.Face;
    const same = kinds.get(own.hashCode) ?? kinds.set(own.hashCode, []).get(own.hashCode)!;
    let kind = same.find((k) => (k.own.wrapped as Topo).IsPartner(own.wrapped));
    if (kind) own.delete();
    else {
      const net = faceNet(own);
      same.push((kind = { own, net: net && onFace(own, net, h) }));
    }
    return kind.net ? [placed(f, kind.net)] : [];
  });
  for (const k of [...kinds.values()].flat()) {
    k.net?.ad.delete();
    k.own.delete();
  }
  id.delete();
  h.forEach((x) => x.delete());
  return out;
}

/** plocha dílu v poloze výskytu */
function placed(f: r.Face, net: FreeFace): FreeFace {
  const oc = r.getOC() as OC;
  const ad = new oc.BRepAdaptor_Surface(f.wrapped, false);
  const loc = (f.wrapped as Topo).Location();
  const tr = loc.Transformation();
  const m = [1, 2, 3].map((i) => [1, 2, 3, 4].map((j) => tr.Value(i, j) as number));
  tr.delete();
  loc.delete();
  // zrcadlená poloha obrací smysl normály, zvětšení její délku
  const det = m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const k = Math.sign(det) / Math.cbrt(Math.abs(det));
  const [n, p] = [new Float64Array(net.n.length), new Float64Array(net.p.length)];
  for (let i = 0; i < n.length; i += 3)
    for (let j = 0; j < 3; j++) {
      const [a, b, c, d] = m[j];
      n[i + j] = k * (a * net.n[i] + b * net.n[i + 1] + c * net.n[i + 2]);
      p[i + j] = a * net.p[i] + b * net.p[i + 1] + c * net.p[i + 2] + d;
    }
  return { ad, uv: net.uv, t: net.t, n, p };
}

/** plocha rovnoběžná se směrem pohledu (stěna vytaženého profilu) obrys uvnitř nemá – šum výpočtu se nesmí tvářit jako přechod */
const FLAT = 1e-6;

export type OutlinePt = { p: Vec3; /** normála plochy – v obrysu kolmá na směr pohledu */ n: Vec3 };
/**
 * Obrysové čáry volných ploch pro směr pohledu `d` (body v prostoru). `exact` = false: body jen po hranách sítě – stačí na otázku,
 * zda čára někde chybí, a u tisíce natočených lopatek ušetří miliony dotazů do jádra (VE28-10).
 */
export function freeOutlines(faces: readonly FreeFace[], d: Vec3, exact = true): OutlinePt[][] {
  const oc = r.getOC() as OC;
  const h = tools(oc);
  const out: OutlinePt[][] = [];
  for (const f of faces) {
    const g = new Float64Array(f.n.length / 3);
    for (let i = 0; i < g.length; i++) g[i] = f.n[3 * i] * d[0] + f.n[3 * i + 1] * d[1] + f.n[3 * i + 2] * d[2] - FLAT;
    let last: Vec3 = [0, 0, 0];
    const at = (u: number, v: number) => ((last = surfaceNormal(f.ad, h, u, v)), last[0] * d[0] + last[1] * d[1] + last[2] * d[2] - FLAT);
    const ids = new Map<number, number>();
    const pts: OutlinePt[] = [];
    const links: number[][] = [];
    /** bod obrysu na hraně sítě: přechod znaménka zpřesněný půlením se sečnou */
    const node = (i: number, j: number): number => {
      const [a, b] = i < j ? [i, j] : [j, i];
      const key = a * g.length + b;
      const old = ids.get(key);
      if (old !== undefined) return old;
      let [s0, s1, g0, g1] = [0, 1, g[a], g[b]];
      const push = (q: OutlinePt): number => {
        const id = pts.push(q) - 1;
        links.push([]);
        ids.set(key, id);
        return id;
      };
      if (!exact) {
        const s = g0 / (g0 - g1);
        const mix = (l: Float64Array) => [0, 1, 2].map((k) => l[3 * a + k] + (l[3 * b + k] - l[3 * a + k]) * s) as Vec3;
        return push({ p: mix(f.p), n: mix(f.n) });
      }
      const on = (s: number) => [f.uv[2 * a] + (f.uv[2 * b] - f.uv[2 * a]) * s, f.uv[2 * a + 1] + (f.uv[2 * b + 1] - f.uv[2 * a + 1]) * s] as const;
      let s = 0.5;
      for (let k = 0; k < 24 && s1 - s0 > 1e-6; k++) {
        s = k % 3 === 2 ? (s0 + s1) / 2 : Math.min(s1 - 1e-7, Math.max(s0 + 1e-7, s0 + ((s1 - s0) * g0) / (g0 - g1)));
        const x = at(...on(s));
        // obrys se v pohledu pohne jen o R·x²/2: při 1e-5 radiánu a poloměru metru o 5e-8 mm (MO28-96, dřív zbytečně 1e-7)
        if (Math.abs(x) < 1e-5) break;
        if (x > 0 === g0 > 0) [s0, g0] = [s, x];
        else [s1, g1] = [s, x];
      }
      // `h` a `last` drží poslední dohledaný bod
      return push({ p: [h[0].X(), h[0].Y(), h[0].Z()], n: last });
    };
    for (let k = 0; k < f.t.length; k += 3) {
      const [a, b, c] = [f.t[k], f.t[k + 1], f.t[k + 2]];
      const s = [g[a] > 0, g[b] > 0, g[c] > 0];
      if (s[0] === s[1] && s[1] === s[2]) continue;
      const [o, p, q] = s[1] === s[2] ? [a, b, c] : s[0] === s[2] ? [b, a, c] : [c, a, b];
      const [x, y] = [node(o, p), node(o, q)];
      links[x].push(y);
      links[y].push(x);
    }
    // řetězení: nejdřív otevřené čáry od konců, pak uzavřené
    const used = new Uint8Array(pts.length);
    const walk = (from: number) => {
      const l = [pts[from]];
      used[from] = 1;
      let cur = from;
      for (;;) {
        const next = links[cur].find((x) => !used[x]);
        if (next === undefined) break;
        used[next] = 1;
        l.push(pts[next]);
        cur = next;
      }
      if (l.length > 2 && links[cur].includes(from)) l.push(pts[from]);
      if (l.length > 1) out.push(l);
    };
    for (let i = 0; i < pts.length; i++) if (!used[i] && links[i].length === 1) walk(i);
    for (let i = 0; i < pts.length; i++) if (!used[i]) walk(i);
  }
  h.forEach((x) => x.delete());
  return out;
}

type Topo = OC;
const coarse = new WeakMap<object, FreeFace[]>();
/**
 * Hrubší síť jen pro otázku „chybí jádru kus obrysu?“. Kopírují se jen volné plochy a plocha opakovaného dílu jednou – kopie celé
 * sestavy (uložit a znovu načíst) kvůli několika pružinám stála přes 500 MB paměti jádra.
 */
function coarseFaces(shape: r.Shape3D, size: number): FreeFace[] {
  const old = coarse.get(shape);
  if (old) return old;
  const free = shape.faces.filter(isFree);
  const out: FreeFace[] = [];
  if (free.length) {
    const oc = r.getOC() as OC;
    const id = new oc.TopLoc_Location();
    const kinds = new Map<number, number[]>();
    const local: r.Face[] = [];
    const kindOf = free.map((f) => {
      const own = r.cast((f.wrapped as Topo).Located(id, false)) as unknown as r.Face; // plocha dílu bez polohy výskytu
      const same = kinds.get(own.hashCode) ?? kinds.set(own.hashCode, []).get(own.hashCode)!;
      const hit = same.find((k) => (local[k].wrapped as Topo).IsPartner(own.wrapped));
      if (hit !== undefined) {
        own.delete();
        return hit;
      }
      same.push(local.length);
      return local.push(own) - 1;
    });
    id.delete();
    const set = r.makeCompound(local as never) as unknown as r.Shape3D;
    const copy = r.deserializeShape(set.serialize()) as r.Shape3D;
    copy.mesh({ tolerance: Math.max(0.02, size / 4000), angularTolerance: 0.25 });
    const nets = copy.faces.map(faceNet);
    if (nets.length !== local.length) throw new Error(`free faces: ${nets.length} ≠ ${local.length}`);
    const h = tools(oc);
    free.forEach((f, i) => {
      const net = nets[kindOf[i]];
      if (net) out.push(onFace(f, net, h));
    });
    h.forEach((x) => x.delete());
    for (const x of [copy, set, ...local]) x.delete();
  }
  coarse.set(shape, out);
  return out;
}

const edgeDots = new WeakMap<object, Float64Array>();
/** jádro nenašlo podstatnou část obrysu volné plochy; `kernel` = obrysové čáry z jádra */
export function outlineMissing(shape: r.Shape3D, cam: Cam, kernel: () => r.Edge[]): boolean {
  if (!shape.faces.some(isFree)) return false;
  const [lo, hi] = fastBounds(shape);
  const size = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  const faces = coarseFaces(shape, size);
  const rough = freeOutlines(faces, cam.d, false);
  if (!rough.length) return false;
  const up: Vec3 = [cam.d[1] * cam.x[2] - cam.d[2] * cam.x[1], cam.d[2] * cam.x[0] - cam.d[0] * cam.x[2], cam.d[0] * cam.x[1] - cam.d[1] * cam.x[0]];
  const flat = (p: Vec3): Vec2 => [p[0] * cam.x[0] + p[1] * cam.x[1] + p[2] * cam.x[2], p[0] * up[0] + p[1] * up[1] + p[2] * up[2]];
  const S = Math.max(0.05, size / 1000);
  const cells = new Set<number>();
  const key = (x: number, y: number) => x * 1e6 + y;
  const mark = (p: Vec2) => void cells.add(key(Math.round(p[0] / S), Math.round(p[1] / S)));
  const steps = (l: r.Edge[]): Vec3[] =>
    l.flatMap((e) => {
      const q = edgeSteps(e, Math.max(2, Math.min(4000, Math.ceil(e.length / (0.8 * S)))));
      e.delete();
      return q;
    });
  for (const q of steps(kernel())) mark(flat(q));
  // hrany tělesa jsou pro všechny směry tytéž
  let fix = edgeDots.get(shape);
  if (!fix) edgeDots.set(shape, (fix = Float64Array.from(steps(shape.edges).flat())));
  for (let i = 0; i < fix.length; i += 3) mark(flat([fix[i], fix[i + 1], fix[i + 2]]));
  const missing = (own: OutlinePt[][]): boolean => {
    let gone = 0;
    for (const l of own)
    for (let i = 1; i < l.length; i++) {
      const [a, b] = [flat(l[i - 1].p), flat(l[i].p)];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / S));
      for (let k = 0; k < n; k++) {
        const [x, y] = [0, 1].map((j) => Math.round((a[j] + ((b[j] - a[j]) * (k + 0.5)) / n) / S));
        if (![-1, 0, 1].some((p) => [-1, 0, 1].some((q) => cells.has(key(x + p, y + q))))) gone += Math.hypot(b[0] - a[0], b[1] - a[1]) / n;
      }
    }
    return gone > size / 100;
  };
  // přibližný obrys mezi uzly sítě může ležet kousek vedle – podezření potvrdí přesný
  return missing(rough) && missing(freeOutlines(faces, cam.d));
}
