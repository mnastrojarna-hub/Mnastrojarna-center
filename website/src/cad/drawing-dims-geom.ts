/**
 * Geometrický výtah tělesa pro Chytré kóty (běží v jádře – web worker / vitest s OpenCascade):
 * válcové, kuželové, toroidní a rovinné plochy s osou, poloměry a rozsahem podél osy, vnější / vnitřní strana.
 * Z něj plánovač (cad/drawing-dims.ts) pozná rotační díl, osazení, zápichy, sražení, zaoblení a díry.
 */
import * as r from "replicad";
import type { Vec3 } from "./types";
import { noteBug } from "./w28hlaseni/quiet";

export type GAxis = { /** jednotkový směr (největší složka kladná) */ dir: Vec3; /** bod osy nejblíž počátku */ p: Vec3 };
/** obálka bodů hran plochy (souřadnice modelu) – kde plocha leží; kontrola kót (cad/dim-brep.ts) podle ní páruje kótu s plochou */
export type GBox = [Vec3, Vec3];
export type GCyl = GAxis & { r: number; t0: number; t1: number; /** vnější plocha (materiál uvnitř) */ ext: boolean; area: number; face: number; /** úhel plochy kolem osy [rad] z plochy (2π = celý válec; méně = zaoblení, konec drážky) */ sweep?: number; box?: GBox };
export type GCone = GAxis & { t0: number; t1: number; r0: number; r1: number; ext: boolean; area: number; face: number; box?: GBox };
export type GTorus = GAxis & { /** střed (t podél osy) */ t: number; R: number; r: number; area: number; face: number; box?: GBox; /** toroidní drážka / výstupek (obě okrajové kružnice na stejném poloměru) – poloha podél osy se kótuje */ groove?: true; /** celý obvod průřezu (prstenec, ne zaoblení hrany) */ tube?: true; /** úhel prstence kolem osy [rad] */ sweep?: number };
export type GPlane = { n: Vec3; c: Vec3; area: number; face: number; /** poloměry kruhových hran (střed, poloměr) */ circles: { c: Vec3; r: number }[]; box?: GBox };
/**
 * Plocha mimo roviny, válce, kužele a anuloidy (sečtená v `otherArea`): druh plochy jádra (BSPLINE_SURFACE, BEZIER_SURFACE,
 * SPHERE, …), plocha, obálka hran a poloměry kruhových hran. Kontrola kót (dim-brep.ts) z nich pozná rohový přechod zaoblení
 * se setbackem a obecnou plochu volného tvaru (vlna 24, kolo 12 – INT3-SETBACK-LIST).
 */
export type GOther = { face: number; area: number; type: string; box?: GBox; /** poloměry kruhových hran plochy */ arcs: number[]; /** koule: střed a poloměr */ ball?: { c: Vec3; r: number }; /** plocha zapsaná jako spline je ve skutečnosti rovina (bok šablonovaného zubu): normála a bod */ flat?: { n: Vec3; c: Vec3 } };
/** celý díl je koule (kulička ložiska) – kótuje se jednou „SØ“ (ISO 129-1) */
export function wholeBall(g: Pick<PartGeom, "bbox" | "others" | "cyls" | "cones" | "tori" | "planes">): { c: Vec3; r: number } | null {
  if (g.cyls.length || g.cones.length || g.tori.length || g.planes.length || !g.others?.length) return null;
  const b = g.others[0].ball;
  return b && g.others.every((x) => x.ball && Math.abs(x.ball.r - b.r) < 1e-6) && [0, 1, 2].every((k) => Math.abs(g.bbox[1][k] - g.bbox[0][k] - 2 * b.r) < 1e-3) ? b : null;
}
/** nápis na dílu: střed, normála roviny, směr řádku, poloviny šířky a výšky */
export type GText = { id: string; name: string; text: string; height: number; depth: number; cut: boolean; c: Vec3; n: Vec3; u: Vec3; half: [number, number] };
export type PartGeom = {
  bbox: [Vec3, Vec3];
  cyls: GCyl[];
  cones: GCone[];
  tori: GTorus[];
  planes: GPlane[];
  otherArea: number;
  /** plochy sečtené v `otherArea` jednotlivě (vlna 24, kolo 12); starší výtah (mezipaměť, soubor) je nemá */
  others?: GOther[];
  faces: number;
  /**
   * výtah BEZ těles pružin kreslených zjednodušeně vedle jiného materiálu (názvy vynechaných těles; `bbox` = obálka dílu bez
   * nich) – RES-INT4-SEDLO: R8 a Chytré kóty kótují desku, rozměry pružiny nese pružina (tabulka pružiny)
   */
  springFree?: string[];
  /** nápisy (prvek Text), jejichž plochy ve výtahu nejsou – určuje je popis s textem, výškou a hloubkou (w28motor/text-faces.ts) */
  texts?: GText[];
  /** anuloidy a válce z oblouků, kterými se staví křivka (spline) skici – přesunuté mezi `others` (w27vykres/curve-faces.ts) */
  curve?: { tori: GTorus[]; cyls: GCyl[]; seams: CurveSeam[] };
};
/** spoj dvou oblouků křivky na tělese: kružnice (střed, osa, poloměr) z rotace, nebo přímka (bod, směr) z vysunutí */
export type CurveSeam = { p: Vec3; dir: Vec3; r?: number; /** body křivky těsně před spojem a za ním – poznají obrys (bod obratu křivky v pohledu) */ nb?: Vec3[] };

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const V = (v: { x: number; y: number; z: number }): Vec3 => [v.x, v.y, v.z];
const pnt = (p: { X(): number; Y(): number; Z(): number }): Vec3 => [p.X(), p.Y(), p.Z()];

/** osa v normálním tvaru: směr s kladnou největší složkou, bod nejblíž počátku */
export function normAxis(loc: Vec3, d: Vec3): GAxis {
  const l = len(d) || 1;
  let dir = mul(d, 1 / l);
  const k = [0, 1, 2].reduce((m, i) => (Math.abs(dir[i]) > Math.abs(dir[m]) ? i : m), 0);
  if (dir[k] < 0) dir = mul(dir, -1);
  dir = dir.map((v) => (Math.abs(v) < 1e-9 ? 0 : v)) as Vec3;
  return { dir, p: sub(loc, mul(dir, dot(loc, dir))) };
}

/** body hran plochy (kruhové hrany: středy a poloměry) */
function edgeInfo(f: r.Face): { pts: Vec3[]; circles: { c: Vec3; r: number; n: Vec3 }[] } {
  const pts: Vec3[] = [];
  const circles: { c: Vec3; r: number; n: Vec3 }[] = [];
  for (const e of f.edges) {
    try {
      const a = V(e.pointAt(0));
      const b = V(e.pointAt(0.5));
      const c = V(e.pointAt(1));
      pts.push(a, b, c);
      if (e.geomType === "CIRCLE") {
        const m = V(e.pointAt(0.25));
        const cc = circumcenter(a, m, b);
        const ab = sub(m, a);
        const ac = sub(b, a);
        const n: Vec3 = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
        if (cc) circles.push({ c: cc, r: len(sub(a, cc)), n: mul(n, 1 / (len(n) || 1)) });
      }
    } catch (bug0) {
      noteBug(bug0, "drawing-dims-geom.edgeInfo");
      /* hrana bez geometrie */
    }
  }
  return { pts, circles };
}

/** obálka bodů (null = žádné body) */
function boxOf(pts: Vec3[]): GBox | undefined {
  if (!pts.length) return undefined;
  const lo: Vec3 = [Infinity, Infinity, Infinity];
  const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const p of pts)
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], p[k]);
      hi[k] = Math.max(hi[k], p[k]);
    }
  const r6 = (v: number) => Math.round(v * 1e6) / 1e6 + 0;
  return [lo.map(r6) as Vec3, hi.map(r6) as Vec3];
}

/** plocha obíhá celý obvod (rozsah parametru u = 2π) */
function aroundU(f: r.Face): boolean {
  try {
    const b = f.UVBounds;
    return b.uMax - b.uMin >= 2 * Math.PI - 1e-3;
  } catch (bug0) {
    noteBug(bug0, "drawing-dims-geom.aroundU");
    return false;
  }
}

type SurfAt = { Value(u: number, v: number): { X(): number; Y(): number; Z(): number; delete?(): void } };

/**
 * Vrcholy oblouku (krajní body ve směru os) části válcové plochy. Jen u plochy, která vyplňuje celý svůj rozsah parametrů
 * (obsah = r · úhel · délka) – u oříznuté plochy by vrchol mohl ležet v odebraném místě.
 */
function arcTips(f: r.Face, ad: SurfAt, area: number, rad: number): Vec3[] {
  try {
    const b = f.UVBounds;
    const du = b.uMax - b.uMin;
    const dv = b.vMax - b.vMin;
    if (!(du > 0) || !(dv > 0) || Math.abs(rad * du * dv - area) > 1e-3 * area) return [];
    const at = (u: number, v: number): Vec3 => {
      const q = ad.Value(u, v);
      const out = pnt(q as never);
      q.delete?.();
      return out;
    };
    const o = mul(at(0, b.vMin), 0.5);
    const c: Vec3 = [0, 1, 2].map((k) => o[k] + at(Math.PI, b.vMin)[k] / 2) as Vec3;
    const x = sub(at(0, b.vMin), c);
    const y = sub(at(Math.PI / 2, b.vMin), c);
    const out: Vec3[] = [];
    for (let k = 0; k < 3; k++) {
      if (Math.hypot(x[k], y[k]) < 1e-9) continue;
      const top = Math.atan2(y[k], x[k]);
      for (const t of [top, top + Math.PI]) {
        const u = b.uMin + ((((t - b.uMin) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI));
        if (u <= b.uMax) out.push(at(u, b.vMin), at(u, b.vMax));
      }
    }
    return out;
  } catch (bug0) {
    noteBug(bug0, "drawing-dims-geom.arcTips");
    return [];
  }
}

function circumcenter(a: Vec3, b: Vec3, c: Vec3): Vec3 | null {
  const ab = sub(b, a);
  const ac = sub(c, a);
  const n: Vec3 = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
  const n2 = dot(n, n);
  if (n2 < 1e-12) return null;
  const cross = (u: Vec3, v: Vec3): Vec3 => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const t1 = mul(cross(n, ab), dot(ac, ac));
  const t2 = mul(cross(ac, n), dot(ab, ab));
  const s = mul([t1[0] + t2[0], t1[1] + t2[1], t1[2] + t2[2]], 1 / (2 * n2));
  return [a[0] + s[0], a[1] + s[1], a[2] + s[2]];
}

/**
 * Přesný anuloid z parametrů plochy (AU28-26). Z kruhových hran nejde, když prstenec ořízla rovina přes osu: zbyly jen kružnice
 * průřezu a vyšel „R0“, nebo plocha skončila mezi volnými tvary. P(u, v) = O + (R + r·cos v)·(cos u·X + sin u·Y) + r·sin v·Z.
 */
function torusOf(f: r.Face): (GAxis & { t: number; R: number; r: number; tube: boolean; sweep: number }) | null {
  type P = { X(): number; Y(): number; Z(): number; delete?(): void };
  const oc = r.getOC() as unknown as { BRepAdaptor_Surface: new (f: unknown, restr: boolean) => { Value(u: number, v: number): P; delete(): void } };
  const ad = new oc.BRepAdaptor_Surface(f.wrapped, false);
  const at = (u: number, v: number): Vec3 => {
    const q = ad.Value(u, v);
    const out = pnt(q);
    q.delete?.();
    return out;
  };
  try {
    const [a, b, i, h] = [at(0, 0), at(Math.PI, 0), at(0, Math.PI), at(0, Math.PI / 2)];
    const O = mul([a[0] + b[0], a[1] + b[1], a[2] + b[2]], 0.5);
    const rr = len(sub(a, i)) / 2;
    const R = len(sub(a, b)) / 2 - rr;
    const mid = mul([a[0] + i[0], a[1] + i[1], a[2] + i[2]], 0.5);
    if (!(rr > 1e-9) || !(R > 1e-9)) return null;
    const ax = normAxis(O, mul(sub(h, mid), 1 / rr));
    const uv = f.UVBounds;
    return { ...ax, t: dot(sub(O, ax.p), ax.dir), R, r: rr, tube: uv.vMax - uv.vMin > 1.9 * Math.PI, sweep: uv.uMax - uv.uMin };
  } catch (e) {
    noteBug(e, "drawing-dims-geom.torus");
    return null;
  } finally {
    ad.delete();
  }
}
/** střed a poloměr kulové plochy */
function ballOf(f: r.Face): Pick<GOther, "ball"> {
  const oc = r.getOC() as unknown as { BRepAdaptor_Surface: new (f: unknown, restr: boolean) => { Sphere(): { Radius(): number; Location(): { X(): number; Y(): number; Z(): number } }; delete(): void } };
  const ad = new oc.BRepAdaptor_Surface(f.wrapped, false);
  try {
    const s = ad.Sphere();
    return { ball: { c: pnt(s.Location()), r: s.Radius() } };
  } catch (e) {
    noteBug(e, "drawing-dims-geom.ball");
    return {};
  } finally {
    ad.delete();
  }
}
/** spline, jejíž body i normály leží v jedné rovině (přímkové šablonování mezi rovnoběžnými hranami) */
function flatOf(f: r.Face, type: string, pts: readonly Vec3[]): Pick<GOther, "flat"> {
  if (!/BSPLINE|BEZIER|EXTRUSION/.test(type) || pts.length < 6) return {};
  try {
    const c = V(f.pointOnSurface(0.5, 0.5));
    const one = (v: Vec3) => mul(v, 1 / (len(v) || 1));
    const n = one(V(f.normalAt(f.pointOnSurface(0.5, 0.5))));
    const off = (q: Vec3) => Math.abs(dot(sub(q, c), n));
    if (pts.some((q) => off(q) > 1e-4)) return {};
    for (const [u, v] of [[0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]]) {
      const q = f.pointOnSurface(u, v);
      if (off(V(q)) > 1e-4 || dot(one(V(f.normalAt(q))), n) < 1 - 1e-7) return {};
    }
    return { flat: { n, c } };
  } catch (bug0) {
    noteBug(bug0, "drawing-dims-geom.flatOf");
    return {};
  }
}

const cache = new WeakMap<object, PartGeom>();

/** Geometrický výtah tělesa (s mezipamětí pro totéž těleso). */
export function partGeom(shape: r.Shape3D): PartGeom {
  const hit = cache.get(shape);
  if (hit) return hit;
  const g = partGeomRaw(shape);
  cache.set(shape, g);
  return g;
}

function partGeomRaw(shape: r.Shape3D): PartGeom {
  const bb = shape.boundingBox.bounds as [Vec3, Vec3];
  const out: PartGeom = { bbox: [bb[0], bb[1]], cyls: [], cones: [], tori: [], planes: [], otherArea: 0, others: [], faces: 0 };
  // plocha mimo rozpoznané druhy: do `otherArea` a jednotlivě do `others` (druh, obálka hran, poloměry kruhových hran)
  const other = (f: r.Face, index: number, area: number, type: string) => {
    out.otherArea += area;
    let info: { pts: Vec3[]; circles: { r: number }[] } = { pts: [], circles: [] };
    try {
      info = edgeInfo(f);
    } catch (bug0) {
      noteBug(bug0, "drawing-dims-geom.other");
      /* hrany bez geometrie */
    }
    const box = boxOf(info.pts);
    out.others!.push({ face: index, area, type, ...(box ? { box } : {}), arcs: info.circles.map((c) => c.r), ...(type === "SPHERE" ? ballOf(f) : {}), ...flatOf(f, type, info.pts) });
  };
  let faces: r.Face[] = [];
  try {
    faces = shape.faces;
  } catch {
    return out;
  }
  out.faces = faces.length;
  faces.forEach((f, index) => {
    let area = 0;
    try {
      area = r.measureArea(f);
    } catch (bug0) {
      noteBug(bug0, "drawing-dims-geom.partGeomRaw");
      /* bez plochy */
    }
    let type = "";
    try {
      type = f.geomType as string;
    } catch {
      other(f, index, area, "");
      return;
    }
    try {
      if (type === "PLANE") {
        const { pts, circles } = edgeInfo(f);
        const mid = V(f.center); // jednou – u desky se stovkami děr trvá i půl vteřiny (RZ28-08)
        out.planes.push({ n: V(f.normalAt(mid)), c: mid, area, face: index, circles, ...(boxOf(pts) ? { box: boxOf(pts) } : {}) });
        return;
      }
      if (type !== "CYLINDRE" && type !== "CONE" && type !== "TORUS") {
        other(f, index, area, type);
        return;
      }
      const { pts, circles } = edgeInfo(f);
      const ring = type === "TORUS" ? torusOf(f) : null;
      if (ring?.tube && ring.sweep < 2 * Math.PI - 1e-3) {
        out.tori.push({ dir: ring.dir, p: ring.p, t: ring.t, R: ring.R, r: ring.r, area, face: index, tube: true, sweep: ring.sweep, ...(boxOf(pts) ? { box: boxOf(pts) } : {}) });
        return;
      }
      const mid = V(f.pointOnSurface(0.5, 0.5));
      const nrm = V(f.normalAt(f.pointOnSurface(0.5, 0.5)));
      const radialOf = (ax: GAxis, q: Vec3) => sub(sub(q, ax.p), mul(ax.dir, dot(sub(q, ax.p), ax.dir)));
      if (type === "CYLINDRE") {
        const oc = r.getOC() as unknown as { BRepAdaptor_Surface: new (f: unknown, restr: boolean) => { Cylinder(): never; delete(): void } };
        const ad = new oc.BRepAdaptor_Surface(f.wrapped, false);
        try {
          const cyl = ad.Cylinder() as unknown as { Radius(): number; Axis(): { Location(): never; Direction(): never } };
          const ax = normAxis(pnt(cyl.Axis().Location()), pnt(cyl.Axis().Direction()));
          const ts = pts.map((q) => dot(sub(q, ax.p), ax.dir));
          const t0 = Math.min(...ts);
          const t1 = Math.max(...ts);
          // úhel plochy kolem osy z plochy (A = r·φ·délka); díra proříznutá jinou dírou má o kousek méně než 2π
          let sweep = Math.min(2 * Math.PI, area / Math.max(1e-12, cyl.Radius() * Math.max(1e-9, t1 - t0)));
          const ext = dot(radialOf(ax, mid), nrm) > 0;
          let box = boxOf(pts);
          // KT28-10: krátká díra ve stěně trubky má oba konce zakřivené – z plochy vyjde 227° místo celého obvodu a její hrany jsou
          // proložené křivky bez kružnic. Rozhodne rozsah parametru plochy: celý obvod = díra (Ø), obálka z osy a poloměru
          // MO28-38: totéž vnější válec s okny (klec ložiska) – „R99,1“ vedle Ø198,2 nemá smysl
          if (sweep < 2 * Math.PI - 0.05 && aroundU(f)) {
            sweep = 2 * Math.PI;
            const h = [0, 1, 2].map((k) => cyl.Radius() * Math.sqrt(Math.max(0, 1 - ax.dir[k] ** 2)));
            const e = [t0, t1].map((t) => [0, 1, 2].map((k) => ax.p[k] + ax.dir[k] * t));
            box = [[0, 1, 2].map((k) => Math.min(e[0][k], e[1][k]) - h[k]), [0, 1, 2].map((k) => Math.max(e[0][k], e[1][k]) + h[k])] as GBox;
          } else {
            // oko vzpěry širší než její tělo: oblouk přes víc než půl kruhu má vrchol mimo své hrany – obálka z hran byla 80, oko je Ø100
            const tips = arcTips(f, ad as unknown as SurfAt, area, cyl.Radius());
            if (tips.length) box = boxOf([...pts, ...tips]);
          }
          out.cyls.push({ ...ax, r: cyl.Radius(), t0, t1, ext, area, face: index, sweep, ...(box ? { box } : {}) });
        } finally {
          ad.delete();
        }
        return;
      }
      // kužel a anuloid: osa a poloměry z kruhových hran (gp_Cone / gp_Torus jádro v prohlížeči nezpřístupňuje)
      // osa podle největší kruhové hrany (švová kružnice anuloidu má jinou osu); souosé hrany s ní
      const ref = circles.reduce<(typeof circles)[number] | null>((m, q) => (!m || q.r > m.r ? q : m), null);
      if (!ref) {
        other(f, index, area, type);
        return;
      }
      const ax = normAxis(ref.c, ref.n);
      const tr = circles.filter((q) => Math.abs(Math.abs(dot(q.n, ax.dir)) - 1) < 1e-6).map((q) => ({ t: dot(sub(q.c, ax.p), ax.dir), r: q.r, off: len(radialOf(ax, q.c)) })).filter((q) => q.off <= 1e-3 * (1 + q.r));
      if (tr.length < 2) {
        other(f, index, area, type);
        return;
      }
      tr.sort((a, b) => a.t - b.t);
      if (type === "CONE") {
        const ts = pts.map((q) => dot(sub(q, ax.p), ax.dir));
        out.cones.push({ ...ax, t0: Math.min(...ts, tr[0].t), t1: Math.max(...ts, tr[tr.length - 1].t), r0: tr[0].r, r1: tr[tr.length - 1].r, ext: dot(radialOf(ax, mid), nrm) > 0, area, face: index, ...(boxOf(pts) ? { box: boxOf(pts) } : {}) });
      } else {
        const a = tr[0];
        const b = tr[tr.length - 1];
        const rr = (Math.abs(b.t - a.t) + Math.abs(b.r - a.r)) / 2;
        const m = { t: dot(sub(mid, ax.p), ax.dir), r: len(radialOf(ax, mid)) };
        const cands = [{ t: a.t, r: b.r }, { t: b.t, r: a.r }];
        const best = cands.reduce((x, y) => (Math.abs(Math.hypot(m.t - x.t, m.r - x.r) - rr) <= Math.abs(Math.hypot(m.t - y.t, m.r - y.r) - rr) ? x : y));
        // průřez anuloidu = kružnice přes obě okrajové kružnice a bod plochy (rovina t–r): přesně pro zaoblení i pro jiný výsek
        // (prolis plechu – boky pod úhlem, toroidní drážka / výstupek – OPP1-20, OPP1-21); předpoklad čtvrtkruhu jen záložně
        const D = 2 * (a.t * (b.r - m.r) + b.t * (m.r - a.r) + m.t * (a.r - b.r));
        if (Math.abs(D) > 1e-9) {
          const A2 = a.t * a.t + a.r * a.r;
          const B2 = b.t * b.t + b.r * b.r;
          const M2 = m.t * m.t + m.r * m.r;
          const tc = (A2 * (b.r - m.r) + B2 * (m.r - a.r) + M2 * (a.r - b.r)) / D;
          const rc = (A2 * (m.t - b.t) + B2 * (a.t - m.t) + M2 * (b.t - a.t)) / D;
          const groove = Math.abs(b.r - a.r) < 1e-6 * (1 + a.r);
          out.tori.push({ ...ax, t: tc, R: rc, r: Math.hypot(tc - a.t, rc - a.r), area, face: index, ...(groove ? { groove: true as const } : {}), ...(boxOf(pts) ? { box: boxOf(pts) } : {}) });
          return;
        }
        out.tori.push({ ...ax, t: best.t, R: best.r, r: rr, area, face: index, ...(boxOf(pts) ? { box: boxOf(pts) } : {}) });
      }
    } catch {
      other(f, index, area, type);
    }
  });
  return out;
}
