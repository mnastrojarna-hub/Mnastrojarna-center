/**
 * Rozvin plechu – otvory zadané prvky mimo kartu Plech (Díra, Závit s vrtáním, Vysunutí ubrat, Pole, Zrcadlení…).
 *
 * Rozvin se počítá analyticky z historie plechových prvků (sheetmetal-flat.ts). Co z plechu odebral jiný prvek, se tu určí
 * z těles: rozdíl „před prvkem“ − „po prvku“ se rozdělí na části v rovných plochách plechu a v ohybech a jejich obrys se
 * převede do rozvinu. V ohybu platí neutrální vlákno (délka BA), stejně jako pro celý rozvin.
 *
 * Pojistka: součet objemů převedených částí musí dát celý odebraný objem. Co rozvinout nejde (neprůchozí a šikmá díra, vrták
 * podél příruby, přidaný materiál), výstup ZASTAVÍ chybou – podle tiše neúplného rozvinu by se vyrobil špatný díl.
 */
import type * as R from "replicad";
import { tr } from "../i18n";
import { norm } from "../defaults";
import { arcPoints, circleFrom3, pointInPolygon, type Seg } from "../sketch";
import { resolveDoc } from "../params";
import { holeDrillD } from "../hole-spec";
import { rollIndex } from "../rollback";
import type { CadDoc, Feature, Vec2, Vec3 } from "../types";
import { flatLayout, loopSegs, polygonArea, segsPolygon, type EdgeGeom, type FlatCutter, type FlatLayout, type FlatPanel, type FlatZone } from "./sheetmetal-flat";
import { noteBug } from "../w28hlaseni/quiet";

type Shape = R.Shape3D;
const EPS = 1e-6;
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const vt = (v: { x: number; y: number; z: number }): Vec3 => [v.x, v.y, v.z];
const d2 = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const volOf = (r: typeof R, s: Shape | null) => {
  try {
    return s ? Math.abs(r.measureVolume(s)) : 0;
  } catch (bug0) {
    noteBug(bug0, "sheetmetal-flat-kernel.volOf");
    return 0;
  }
};

// ---------------- 2D smyčky ----------------

const segPts = (s: Seg): Vec2[] => (s.kind === "line" ? [s.a, s.b] : arcPoints(s.a, s.m, s.b, 12));
const rev = (s: Seg): Seg => (s.kind === "line" ? { kind: "line", a: s.b, b: s.a } : { kind: "arc", a: s.b, m: s.m, b: s.a });

/** Úseky v libovolném pořadí → uzavřené smyčky (konce do `tol`); null = některá smyčka se neuzavře. */
export function chainLoops(segs: Seg[], tol: number): Seg[][] | null {
  const rest = segs.filter((s) => s.kind === "arc" || d2(s.a, s.b) > EPS);
  const out: Seg[][] = [];
  while (rest.length) {
    const loop = [rest.shift()!];
    for (;;) {
      const end = loop[loop.length - 1].b;
      if (d2(end, loop[0].a) <= tol && (loop.length > 1 || loop[0].kind === "arc")) break;
      let best = -1;
      let bd = tol;
      let flip = false;
      rest.forEach((s, i) => {
        const [da, db] = [d2(s.a, end), d2(s.b, end)];
        if (Math.min(da, db) > bd) return;
        bd = Math.min(da, db);
        best = i;
        flip = db < da;
      });
      if (best < 0) return null;
      const [s] = rest.splice(best, 1);
      const nx = flip ? rev(s) : s;
      loop.push(nx.kind === "line" ? { kind: "line", a: end, b: nx.b } : { kind: "arc", a: end, m: nx.m, b: nx.b });
    }
    const last = loop[loop.length - 1];
    loop[loop.length - 1] = { ...last, b: loop[0].a };
    out.push(loop);
  }
  return out;
}

/** Celá kružnice složená z oblouků → dva půloblouky (jeden kruhový otvor v DXF); navazující úsečky na přímce → jedna. */
function tidyLoop(loop: Seg[]): Seg[] {
  const cs = loop.map((s) => (s.kind === "arc" ? circleFrom3(s.a, s.m, s.b) : null));
  const c0 = cs[0];
  if (c0 && cs.every((c) => c && d2(c.c, c0.c) < 1e-4 && Math.abs(c.r - c0.r) < 1e-4)) return loopSegs({ kind: "circle", cx: c0.c[0], cy: c0.c[1], r: c0.r, sourceIds: [] } as never);
  const out: Seg[] = [];
  const joins = (p: Seg | undefined, s: Seg) => {
    if (!p || p.kind !== "line" || s.kind !== "line") return false;
    const u: Vec2 = [p.b[0] - p.a[0], p.b[1] - p.a[1]];
    const v: Vec2 = [s.b[0] - s.a[0], s.b[1] - s.a[1]];
    const L = Math.hypot(...u) * Math.hypot(...v);
    return Math.abs(u[0] * v[1] - u[1] * v[0]) < 1e-7 * L && u[0] * v[0] + u[1] * v[1] > 0;
  };
  for (const s of loop) {
    const p = out[out.length - 1];
    if (joins(p, s)) out[out.length - 1] = { kind: "line", a: p!.a, b: s.b };
    else out.push(s);
  }
  if (out.length > 2 && joins(out[out.length - 1], out[0])) {
    const l = out.pop()!;
    out[0] = { kind: "line", a: l.a, b: out[0].b };
  }
  return out;
}
const area = (l: Seg[]) => Math.abs(polygonArea(segsPolygon(l)));

function segDist(p: Vec2, a: Vec2, b: Vec2): number {
  const L = d2(a, b);
  const t = L < 1e-12 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (L * L)));
  return d2(p, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
}
/** nejmenší vzdálenost bodů jedné smyčky od druhé (oboustranně) */
function loopDist(a: Seg[], b: Seg[]): number {
  let m = Infinity;
  const one = (p: Seg[], q: Seg[]) => {
    const pts = p.flatMap(segPts);
    const lines = q.flatMap((s) => {
      const w = segPts(s);
      return w.slice(1).map((x, i) => [w[i], x] as const);
    });
    for (const x of pts) for (const [u, v] of lines) m = Math.min(m, segDist(x, u, v));
  };
  one(a, b);
  one(b, a);
  return m;
}

// ---------------- jádro ----------------

const toPen = (r: typeof R, segs: Seg[]) => {
  let pen = r.draw(segs[0].a);
  for (const s of segs) pen = s.kind === "line" ? pen.lineTo(s.b) : pen.threePointsArcTo(s.b, s.m);
  return pen.close();
};

/** Hrany plochy → úseky v 2D přes `map`; přímky (a kružnice v rovině, `flat`) přesně, ostatní křivky lomeně. */
function faceSegs(face: R.Face, map: (p: Vec3) => Vec2, flat: boolean): Seg[] {
  const out: Seg[] = [];
  for (const e of face.edges) {
    const at = (t: number) => map(vt(e.pointAt(t)));
    const [a, b] = [at(0), at(1)];
    if (e.geomType === "LINE") {
      out.push({ kind: "line", a, b });
      continue;
    }
    if (flat && e.geomType === "CIRCLE") {
      if (d2(a, b) < 1e-7) {
        const m = at(0.5);
        out.push({ kind: "arc", a, m: at(0.25), b: m }, { kind: "arc", a: m, m: at(0.75), b: a });
      } else out.push({ kind: "arc", a, m: at(0.5), b });
      continue;
    }
    const n = Math.max(12, Math.min(96, Math.ceil(e.length / 0.4)));
    const pts = Array.from({ length: n + 1 }, (_, i) => at(i / n));
    for (let i = 0; i < n; i++) out.push({ kind: "line", a: pts[i], b: pts[i + 1] });
  }
  return out;
}

/** Plochy tvaru, jejichž všechny hrany leží na zadané ploše (`on` = odchylka bodu od ní). */
export const facesOn = (s: Shape, on: (p: Vec3) => number) => s.faces.filter((f) => f.edges.length > 0 && f.edges.every((e) => [0, 0.23, 0.5, 0.81, 1].every((t) => Math.abs(on(vt(e.pointAt(t)))) < 2e-4)));

const invFlat = (p: FlatPanel, q: Vec2): Vec2 => {
  const m = p.toFlat;
  const det = m.x[0] * m.y[1] - m.x[1] * m.y[0] || 1;
  const v: Vec2 = [q[0] - m.o[0], q[1] - m.o[1]];
  return [(v[0] * m.y[1] - v[1] * m.y[0]) / det, (m.x[0] * v[1] - m.x[1] * v[0]) / det];
};
const mapSegs = (l: Seg[], f: (p: Vec2) => Vec2): Seg[] => l.map((s) => (s.kind === "line" ? { kind: "line", a: f(s.a), b: f(s.b) } : { kind: "arc", a: f(s.a), m: f(s.m), b: f(s.b) }));

/** Deska panelu mezi hloubkami z0 > z1 (0 = líc, −t = rub), ořezaná na jeho část rozvinu. */
function panelSlab(r: typeof R, p: FlatPanel, z0: number, z1: number): Shape {
  const pl = new r.Plane(add(p.frame.O, mul(p.frame.N, z1)), p.frame.X, p.frame.N);
  let s = toPen(r, mapSegs(p.dom, (q) => invFlat(p, q))).sketchOnPlane(pl).extrude(z0 - z1) as Shape;
  const pts = p.dom.flatMap(segPts);
  const big = 4 * Math.max(1, ...pts.map((q) => d2(q, pts[0])));
  for (const c of p.clips) {
    const w = c.w;
    const u: Vec2 = [-w[1], w[0]];
    const lo = c.min ?? -big;
    const hi = c.max ?? big;
    const at = (x: number, y: number) => invFlat(p, [c.a[0] + u[0] * x + w[0] * y, c.a[1] + u[1] * x + w[1] * y]);
    const box = r.draw(at(-big, lo)).lineTo(at(big, lo)).lineTo(at(big, hi)).lineTo(at(-big, hi)).close().sketchOnPlane(pl).extrude(z0 - z1) as Shape;
    s = s.intersect(box) as Shape;
  }
  return s;
}

/** Výseč ohybu mezi poloměry r0 < r1. */
function zoneSolid(r: typeof R, z: FlatZone, r0: number, r1: number): Shape {
  const a = (z.angle * Math.PI) / 180;
  const P = (rho: number, th: number): Vec2 => [rho * Math.sin(th), -rho * Math.cos(th)];
  const pl = new r.Plane(add(z.C, mul(z.u, z.from)), z.w, z.u);
  return r.draw(P(r0, 0)).threePointsArcTo(P(r0, a), P(r0, a / 2)).lineTo(P(r1, a)).threePointsArcTo(P(r1, 0), P(r1, a / 2)).close().sketchOnPlane(pl).extrude(z.to - z.from) as Shape;
}

/** Odečte smyčky z obrysu rozvinu (otvor přes okraj nebo přes jinou díru); null = nezbyl by jeden souvislý plech. */
function cutLoops(r: typeof R, solidsOf: (s: Shape) => Shape[], outer: Seg[], holes: Seg[][], loops: Seg[][]): { outer: Seg[]; holes: Seg[][] } | null {
  const plate = (l: Seg[], z: number, h: number) => (toPen(r, l).sketchOnPlane("XY", z) as unknown as { extrude: (d: number) => Shape }).extrude(h);
  let s = plate(outer, 0, 1);
  for (const h of [...holes, ...loops]) s = s.cut(plate(h, -1, 3)) as Shape;
  if (solidsOf(s).length !== 1) return null;
  const f = facesOn(s, (p) => p[2]);
  if (f.length !== 1) return null;
  const ls = chainLoops(faceSegs(f[0], (p) => [p[0], p[1]], true), 1e-4);
  if (!ls?.length) return null;
  const ranked = ls.map(tidyLoop).sort((a, b) => area(b) - area(a));
  return { outer: ranked[0], holes: ranked.slice(1) };
}

/** Nejmenší průměr vrtáku díry, i opakované polem nebo zrcadlením (0 = prvek není díra). */
function drillOf(doc: CadDoc, f: Feature, depth = 0): number {
  if (f.type === "hole") return holeDrillD(f);
  const d = f as { featureId?: string; featureIds?: string[]; data?: { features?: unknown } };
  const ids = [...(d.featureIds ?? []), ...(d.featureId ? [d.featureId] : []), ...(Array.isArray(d.data?.features) ? (d.data.features as string[]) : [])];
  const all = depth > 4 ? [] : ids.flatMap((id) => doc.features.filter((x) => x.id === id)).map((x) => drillOf(doc, x, depth + 1)).filter((x) => x > 0);
  return all.length ? Math.min(...all) : 0;
}

/** Kdo umí z těles určit, co prvek z plechu odebral (jádro). */
export async function kernelCutter(doc: CadDoc): Promise<FlatCutter> {
  const [r, { buildShape, solidsOf }] = await Promise.all([import("replicad"), import("../build")]);
  let bodyName: string | null = null;
  const bodyAfter = async (n: number, baseIndex: number) => {
    const res = await buildShape(doc, n);
    if (bodyName === null) bodyName = (n === baseIndex ? res : await buildShape(doc, baseIndex)).bodies[0]?.name ?? "";
    return { shape: (res.bodies.find((b) => b.name === bodyName)?.shape as Shape | undefined) ?? null, status: res.status.find((s) => s.id === doc.features[n]?.id) };
  };
  const cut: FlatCutter = async ({ index, f, baseIndex, panels, zones, outer, holes, t, k }) => {
    const stop = (why: string): never => {
      throw new Error(tr("Rozvin zastaven – prvek „{0}“ v něm nejde správně zakreslit: {1}", f.name, why));
    };
    const warnings: string[] = [];
    const { shape: before } = await bodyAfter(index - 1, baseIndex);
    const { shape: after, status } = await bodyAfter(index, baseIndex);
    if (status && !status.ok) stop(tr("prvek se nepostavil ({0}). Opravte ho, nebo ho potlačte.", status.error ?? "?"));
    if (!before || !after) return stop(tr("těleso plechu po něm v modelu není."));
    const [vb, va] = [volOf(r, before), volOf(r, after)];
    const removed = before.clone().cut(after.clone()) as Shape;
    const vr = volOf(r, removed);
    const tol = Math.max(0.01, 2e-5 * vr);
    const added = vr - (vb - va);
    if (added > tol) stop(tr("přidává na plech materiál, a ten rozvin nezná. Díl k rozvinutí stavte jen prvky z karty Plech a otvory."));
    if (vr <= tol) return { outer, holes, warnings };

    const finish = f.type === "fillet" || f.type === "chamfer";
    const drill = drillOf(doc, f);
    const notThrough = drill ? tr("díra neprojde plechem skrz kolmo na jeho plochu (slepá díra, vrták podél příruby nebo do hrany). Veďte ji skrz plochu, nebo ji pro rozvin potlačte a vyvrtejte po ohnutí.") : tr("neodebírá celou tloušťku plechu. Kapsu pro rozvin potlačte a vyrobte ji po vyřezání.");
    let seen = 0;
    /** úseky obrysů, které navazují přes čáru ohybu (skládají se až po projití všech částí) */
    const pool: Seg[] = [];
    const loops: Seg[][] = [];
    const active: { z: FlatZone; lines: [Vec2, Vec2][] }[] = [];

    for (const z of zones) {
      const piece = removed.clone().intersect(zoneSolid(r, z, z.R, z.R + t)) as Shape;
      const v = volOf(r, piece);
      if (v <= tol / 10) continue;
      const rho = (p: Vec3) => {
        const q = sub(p, z.C);
        return Math.hypot(dot(q, z.w), dot(q, z.n));
      };
      if (finish) {
        seen += v;
        continue;
      }
      const rn = z.R + k * t;
      const ar = (z.angle * Math.PI) / 180;
      const map = (p: Vec3): Vec2 => {
        const q = sub(p, z.C);
        const s = dot(q, z.u);
        let th = Math.atan2(dot(q, z.w), -dot(q, z.n));
        if (th < -1e-4) th += 2 * Math.PI;
        const w = (th / ar) * z.ba;
        return [z.a[0] + z.u2[0] * s + z.w2[0] * w, z.a[1] + z.u2[1] * s + z.w2[1] * w];
      };
      const line = (w: number): [Vec2, Vec2] => [[z.a[0] + z.w2[0] * w, z.a[1] + z.w2[1] * w], z.u2];
      active.push({ z, lines: [line(0), line(z.ba)] });
      for (const s of solidsOf(piece)) {
        const vs = volOf(r, s);
        if (vs <= tol / 10) continue;
        if (!facesOn(s, (p) => rho(p) - z.R).length || !facesOn(s, (p) => rho(p) - z.R - t).length) stop(tr("v ohybu neprojde celou tloušťkou plechu. Posuňte otvor mimo ohyb, nebo ho veďte skrz."));
        const inner = s.clone().intersect(zoneSolid(r, z, z.R, rn)) as Shape;
        const fs = facesOn(inner, (p) => rho(p) - rn);
        if (!fs.length) stop(tr("obrys v ohybu se nepodařilo určit. Posuňte otvor mimo ohyb."));
        for (const fc of fs) pool.push(...faceSegs(fc, map, false));
        seen += vs;
      }
    }
    const onTangent = (s: Seg) => active.some(({ lines }) => lines.some(([o, u]) => segPts(s).every((p) => Math.abs((p[0] - o[0]) * u[1] - (p[1] - o[1]) * u[0]) < 5e-4)));

    for (const p of panels) {
      const piece = removed.clone().intersect(panelSlab(r, p, 0, -t)) as Shape;
      const v = volOf(r, piece);
      if (v <= tol / 10) continue;
      const depth = (q: Vec3) => dot(sub(q, p.frame.O), p.frame.N);
      const map = (q: Vec3): Vec2 => {
        const d = sub(q, p.frame.O);
        const [x, y] = [dot(d, p.frame.X), dot(d, p.frame.Y)];
        const m = p.toFlat;
        return [m.o[0] + m.x[0] * x + m.y[0] * y, m.o[1] + m.x[1] * x + m.y[1] * y];
      };
      for (const s of solidsOf(piece)) {
        const vs = volOf(r, s);
        if (vs <= tol / 10) continue;
        const top = facesOn(s, depth);
        const bot = facesOn(s, (q) => depth(q) + t);
        const sum = (fs: R.Face[]) => fs.reduce((n, x) => n + r.measureArea(x), 0);
        const [at, ab] = [sum(top), sum(bot)];
        if (at <= EPS || ab <= EPS) {
          // sražení a zaoblení hran plechu se dělá po vyřezání – polotovar zůstává celý; díra ani kapsa takhle vynechat nejde
          if (!finish) stop(notThrough);
          seen += vs;
          continue;
        }
        const seg = (fs: R.Face[]) => fs.map((x) => chainLoops(faceSegs(x, map, true), 1e-4) ?? stop(tr("obrys otvoru se nepodařilo uzavřít.")) as never);
        const topL = seg(top);
        const small = at <= ab ? topL : seg(bot);
        // hrot vrtáku, který plech jen propíchl, není díra skrz
        if (drill && small.flat(2).some((x) => x.kind === "arc" && (circleFrom3(x.a, x.m, x.b)?.r ?? drill) < drill / 2 - 1e-3)) stop(notThrough);
        const large = at <= ab ? seg(bot) : topL;
        const bent = active.length > 0 && small.flat(2).some(onTangent);
        if (bent) {
          const kz = z0Of(p, active, k, t);
          const half = s.clone().intersect(panelSlab(r, p, 0, -kz)) as Shape;
          const fs = facesOn(half, (q) => depth(q) + kz);
          if (!fs.length) stop(tr("obrys u ohybu se nepodařilo určit. Posuňte otvor dál od ohybu."));
          for (const fc of fs) pool.push(...faceSegs(fc, map, true));
        } else {
          // kolmost: užší obrys musí ležet celý v širším (šikmá díra je na líci a rubu posunutá)
          const big = large.flat();
          for (const l of small.flat()) for (const q of l.flatMap(segPts)) if (!big.some((b) => pointInPolygon(q, segsPolygon(b)) || Math.min(...b.map((x) => ptSeg(q, x))) < 2e-3)) stop(tr("otvor není kolmý na plochu plechu. Rozvin se řeže kolmo, takže by po ohnutí neseděl. Zadejte ho kolmo k ploše."));
          for (const l of small) loops.push(...l);
          if (Math.abs(at - ab) > 1e-3 * Math.max(at, ab)) warnings.push(finish ? tr("{0}: sražení nebo zaoblení hran rozvin nekreslí – dělá se po vyřezání.", f.name) : tr("{0}: v rozvinu je jen průchozí otvor, zahloubení se dělá po vyřezání.", f.name));
        }
        seen += vs;
      }
    }
    if (Math.abs(seen - vr) > Math.max(0.02, 1e-3 * vr)) stop(tr("zasahuje mimo rovné plochy a ohyby plechu (například do tvářeného prvku) – v rozvinu by {0} % odebraného materiálu chybělo.", Math.round((100 * Math.abs(vr - seen)) / vr) || 1));
    if (finish && !loops.length) warnings.push(tr("{0}: sražení nebo zaoblení hran rozvin nekreslí – dělá se po vyřezání.", f.name));
    if (pool.length) {
      const ls = chainLoops(pool.filter((s) => !onTangent(s)), 0.02);
      if (!ls) return stop(tr("obrys přes ohyb se nepodařilo uzavřít. Posuňte otvor mimo ohyb."));
      loops.push(...ls);
      warnings.push(tr("{0}: otvor vede přes ohyb. V rozvinu je obrys podle neutrálního vlákna, takže stěny otvoru budou po ohnutí šikmé – přesný otvor vyvrtejte až po ohnutí.", f.name));
    }
    const tidy = loops.map(tidyLoop);
    const polyO = segsPolygon(outer);
    // otvor celý uvnitř plechu a mimo ostatní díry = nová díra; jinak se odečte od obrysu
    const free = tidy.every((l) => l.flatMap(segPts).every((q) => pointInPolygon(q, polyO)) && loopDist(l, outer) > 1e-3 && holes.every((h) => loopDist(l, h) > 1e-3));
    if (free) return { outer, holes: [...holes, ...tidy], warnings };
    // ostatních děr se otvor netýká – zůstanou beze změny a ve stejném pořadí
    const near = holes.filter((h) => tidy.some((l) => loopDist(l, h) <= 1e-3));
    const res = cutLoops(r, solidsOf as (s: Shape) => Shape[], outer, near, tidy);
    if (!res) return stop(tr("po jeho odebrání by rozvin nebyl jeden souvislý plech."));
    return { outer: res.outer, holes: [...holes.filter((h) => !near.includes(h)), ...res.holes], warnings };
  };
  return Object.assign(cut, {
    subtract: (outer: Seg[], holes: Seg[][], loops: Seg[][]) => {
      const near = holes.filter((h) => loops.some((l) => loopDist(l, h) <= 1e-3));
      const res = cutLoops(r, solidsOf as (s: Shape) => Shape[], outer, near, loops);
      return res && { outer: res.outer, holes: [...holes.filter((h) => !near.includes(h)), ...res.holes] };
    },
    volumeStep: async (index: number, baseIndex: number) => volOf(r, (await bodyAfter(index, baseIndex)).shape) - volOf(r, (await bodyAfter(index - 1, baseIndex)).shape),
  });
}

const ptSeg = (q: Vec2, s: Seg): number => {
  const w = segPts(s);
  // oblouk se měří od kružnice, ne od lomené náhrady
  const c = s.kind === "arc" ? circleFrom3(s.a, s.m, s.b) : null;
  if (c) return Math.abs(d2(q, c.c) - c.r);
  return Math.min(...w.slice(1).map((x, i) => segDist(q, w[i], x)));
};

/** hloubka neutrálního vlákna panelu pod lícem podle toho, na které straně je vnitřek přilehlého ohybu */
function z0Of(p: FlatPanel, active: { z: FlatZone }[], k: number, t: number): number {
  const z = active.find(({ z: q }) => q.panels.includes(p.id))?.z ?? active[0].z;
  const inner = dot(sub(z.C, p.frame.O), p.frame.N) > 0; // střed ohybu nad lícem = vnitřek je líc
  return inner ? k * t : (1 - k) * t;
}

/** Rozvin dokumentu v jádře: hrany, plochy a otvory z těles (prvek Rozvinout, akce DXF / SVG / tabulka ohybů, CLI). */
export async function kernelLayout(input: CadDoc, upTo?: number, resolvePoint?: (ref: unknown) => Vec3 | null): Promise<FlatLayout> {
  const { buildShape } = await import("../build");
  const doc = resolveDoc(input).doc;
  const end = upTo ?? rollIndex(doc.features);
  const cache = new Map<number, Shape | null>();
  const bodyBefore = async (fi: number) => {
    if (!cache.has(fi)) cache.set(fi, (await buildShape(doc, fi - 1)).body as Shape | null);
    return cache.get(fi) ?? null;
  };
  const resolve = async (fi: number, ei: number): Promise<EdgeGeom | null> => {
    const e = (await bodyBefore(fi))?.edges[ei];
    return e && e.geomType === "LINE" ? { a: vt(e.startPoint), b: vt(e.endPoint) } : null;
  };
  const resolveFace = async (fi: number, fx: number) => {
    const f = (await bodyBefore(fi))?.faces[fx];
    return f && f.geomType === "PLANE" ? { origin: vt(f.center), normal: norm(vt(f.normalAt(f.center))) } : null;
  };
  return flatLayout(doc, resolve, end, resolveFace, resolvePoint, await kernelCutter(doc));
}

