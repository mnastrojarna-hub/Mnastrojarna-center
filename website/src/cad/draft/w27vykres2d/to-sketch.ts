/**
 * Výkres jako skica do 3D dílu (DD27-10): vybere obrys (celý výkres, jeden pohled nebo výběr), vynechá rámeček s razítkem, kóty,
 * texty, šrafy a osy, spojí volné konce do zadané mezery, odstraní dvojité čáry a převede na milimetry s počátkem v rohu nebo středu.
 */
import { unitMm } from "../layout/util";
import { frameOf } from "./sheet";
import { checkProfile, type ProfileReport } from "../../profile-check";
import { clusterPoints } from "../../point-cluster";
import { uid, type SketchEntity, type Vec2 } from "../../types";
import { cBox, cEnd, cPoint, cRange, cStart, type Curve } from "../curves";
import { angleOf, boxGrow, boxHits, boxUnion, circle3, deg, dist, polar, TAU, type Box } from "../geom";
import { kindOf, entityCurves, type KindCtx } from "../kinds";
import { layerVisible, resolveStyle } from "../layers";
import type { DraftEntity, DraftModel } from "../model";
import { UNITS } from "../units";

export type SketchOrigin = "corner" | "center" | "keep";
export type ToSketchOpts = {
  ids?: string[];
  /** pohled podle pořadí (0 = největší), -1 = všechny; bez zadání největší */
  view?: number;
  /** nejvyšší mezera mezi konci, která se spojí [mm dílu] */
  gap?: number;
  scale?: number;
  origin?: SketchOrigin;
  /** čárkované (neviditelné) hrany vzít taky */
  hidden?: boolean;
  /** osy vložit jako pomocné čáry */
  axes?: boolean;
};
export type SketchView = { box: Box; curves: number };
export type ToSketch = {
  entities: SketchEntity[];
  views: SketchView[];
  view: number;
  /** co se vynechalo (počty) */
  left: { frame: number; dims: number; texts: number; hatches: number; axes: number; hidden: number; duplicate: number; other: number };
  joined: number;
  profile: ProfileReport;
  size: [number, number] | null;
  /** násobek výkres → mm dílu */
  k: number;
};

const AXIS = /center|centre|dashdot|phantom|divide|chain|strichpunkt|mitte|čerchov|cerchov|acad_iso(04|05|08|09|10|11|12|13|14)w|jis_08|jis_09|^osa|^osy/i;
const HIDDEN = /hidden|dashed|verdeckt|čárkovan|carkovan|acad_iso(02|03|07)w|jis_02|gestrichelt|dot/i;
export const NOTE_LAYER = /^(dim|dimension|kot|kót|text|popis|note|pozn|bem(a|ß)|title|razit|razít|border|frame|ram|rám|defpoints|visible view|annot)/i;
type Item = { c: Curve; box: Box; axis: boolean };
const CAP = 200000;

export function draftToSketch(m: DraftModel, o: ToSketchOpts = {}): ToSketch {
  const ctx: KindCtx = { model: m };
  const left = { frame: 0, dims: 0, texts: 0, hatches: 0, axes: 0, hidden: 0, duplicate: 0, other: 0 };
  const want = o.ids?.length ? new Set(o.ids) : null;
  const items: Item[] = [];
  const axes: Item[] = [];
  const visit = (e: DraftEntity, depth: number, layer: string) => {
    if (items.length > CAP) return;
    const lay = e.layer && e.layer !== "0" ? e.layer : layer;
    if (!layerVisible(m, lay)) return;
    if (e.type === "insert") {
      if (depth < 8) for (const p of kindOf(e)?.explode?.(e, ctx) ?? []) visit({ ...(p as object), id: "~", layer: (p as { layer?: string }).layer ?? lay } as DraftEntity, depth + 1, lay);
      return;
    }
    if (e.type === "text" || e.type === "mtext" || (e.type as string) === "attdef") return void left.texts++;
    if (e.type === "dimension" || /leader|tolerance|surface|centermark/i.test(e.type)) return void left.dims++;
    if (e.type === "hatch") return void left.hatches++;
    if (!["line", "circle", "arc", "ellipse", "spline", "polyline"].includes(e.type)) return void left.other++;
    // vrstva s kótami a popisem; výslovný výběr uživatele má přednost
    if (!want && NOTE_LAYER.test(lay)) return void left.dims++;
    const lt = resolveStyle(m, e).linetype?.name ?? "";
    const axis = AXIS.test(lt);
    if (axis) left.axes++;
    else if (HIDDEN.test(lt) && !o.hidden) return void left.hidden++;
    if (axis && !o.axes) return;
    for (const c of entityCurves(e, ctx)) {
      if (c.k === "line" && (c.inf || dist(c.a, c.b) < 1e-9)) continue;
      const box = cBox(c);
      if (box) (axis ? axes : items).push({ c, box, axis });
    }
  };
  for (const e of m.entities) if (!want || want.has(e.id)) visit(e, 0, "0");

  // ---- souvislé skupiny čar, rámeček s razítkem a pohledy
  const all = items.map((i) => i.box).reduce<Box | null>((a, b) => (a ? boxUnion(a, b) : b), null);
  const diag = all ? Math.hypot(all.x1 - all.x0, all.y1 - all.y0) : 1;
  const tol = Math.max(1e-6, diag * 1e-5);
  const ends: Vec2[] = items.flatMap((i) => [cStart(i.c), cEnd(i.c)]);
  const cl = clusterPoints(ends, tol);
  const uf = union(items.length);
  const at = new Map<number, number>();
  cl.forEach((k, j) => {
    const i = j >> 1;
    const f = at.get(k);
    if (f === undefined) at.set(k, i);
    else uf.join(f, i);
  });
  const groups = new Map<number, { idx: number[]; box: Box; straight: boolean }>();
  items.forEach((it, i) => {
    const r = uf.root(i);
    const straight = it.c.k === "line" && (Math.abs(it.c.a[0] - it.c.b[0]) < tol || Math.abs(it.c.a[1] - it.c.b[1]) < tol);
    const g = groups.get(r);
    if (g) (g.idx.push(i), (g.box = boxUnion(g.box, it.box)), (g.straight &&= straight));
    else groups.set(r, { idx: [i], box: it.box, straight });
  });
  let list = [...groups.values()];
  if (all && !want) {
    const drop = frameGroups(list, all, tol, unitMm(m));
    left.frame = drop.reduce((n, g) => n + g.idx.length, 0);
    list = list.filter((g) => !drop.includes(g));
  }
  // pohled = skupiny, jejichž obálky se překrývají (díry uvnitř obrysu, detaily na hraně)
  const views: { idx: number[]; box: Box }[] = [];
  for (const g of [...list].sort((a, b) => area(b.box) - area(a.box))) {
    const near = views.filter((v) => boxHits(v.box, boxGrow(g.box, tol * 10)));
    if (!near.length) views.push({ idx: [...g.idx], box: g.box });
    else {
      const [a, ...rest] = near;
      a.idx.push(...g.idx);
      a.box = boxUnion(a.box, g.box);
      for (const r of rest) (a.idx.push(...r.idx), (a.box = boxUnion(a.box, r.box)), views.splice(views.indexOf(r), 1));
    }
  }
  views.sort((a, b) => area(b.box) - area(a.box));
  const view = o.view === undefined ? (want ? -1 : 0) : o.view;
  const use = view < 0 ? views : views.slice(view, view + 1);
  const box = use.map((v) => v.box).reduce<Box | null>((a, b) => (a ? boxUnion(a, b) : b), null);

  // ---- převod na entity skici v mm dílu
  const k = UNITS[m.vars.units].mm * (o.scale ?? 1);
  const org: Vec2 = !box || o.origin === "keep" ? [0, 0] : o.origin === "center" ? [(box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2] : [box.x0, box.y0];
  const f = (p: Vec2): Vec2 => [snap0((p[0] - org[0]) * k), snap0((p[1] - org[1]) * k)];
  const seen = new Set<string>();
  const out: SketchEntity[] = [];
  const q = (v: number) => Math.round(v * 1e4);
  const push = (e: SketchEntity) => {
    const key = keyOf(e, q);
    if (key && seen.has(key)) return void left.duplicate++;
    if (key) seen.add(key);
    out.push(e);
  };
  for (const v of use) for (const i of v.idx) push(curveToSketch(items[i].c, f, k));
  const joined = joinEnds(out, o.gap ?? 0.05);
  if (o.axes && box) for (const a of axes) if (boxHits(boxGrow(box, tol), a.box)) out.push({ ...curveToSketch(a.c, f, k), construction: true });
  return { entities: out, views: views.map((v) => ({ box: v.box, curves: v.idx.length })), view, left, joined, profile: checkProfile(out), size: box ? [(box.x1 - box.x0) * k, (box.y1 - box.y0) * k] : null, k };
}

const snap0 = (v: number) => (Math.abs(v) < 1e-9 ? 0 : v);
const area = (b: Box) => Math.max(b.x1 - b.x0, 1e-9) * Math.max(b.y1 - b.y0, 1e-9);
function union(n: number) {
  const p = Array.from({ length: n }, (_, i) => i);
  const root = (i: number): number => {
    while (p[i] !== i) i = p[i] = p[p[i]];
    return i;
  };
  return { root, join: (a: number, b: number) => void (p[root(a)] = root(b)) };
}

/** rámeček listu: vnější obdélník v poměru formátu (1:√2) kolem všeho, a vodorovné a svislé čáry, které se ho dotýkají (razítko, dělení) */
function frameGroups<G extends { idx: number[]; box: Box; straight: boolean }>(list: G[], all: Box, tol: number, u: number): G[] {
  const [W, H] = [all.x1 - all.x0, all.y1 - all.y0];
  const r = Math.max(W, H) / Math.max(1e-9, Math.min(W, H));
  const drop: G[] = [];
  const big = list.filter((g) => g.straight && g.box.x1 - g.box.x0 > 0.9 * W && g.box.y1 - g.box.y0 > 0.88 * H);
  // poměr stran listu; vnitřní rámeček bývá o okraje užší, proto volnější mez
  if (!big.length || Math.abs(r - Math.SQRT2) > 0.12 || big.length === list.length) return drop;
  drop.push(...big);
  const edges = big.map((g) => g.box);
  const near = tol * 20;
  for (let again = true; again; ) {
    again = false;
    for (const g of list) {
      if (drop.includes(g) || !g.straight) continue;
      const touch = edges.some((b) => Math.abs(g.box.x0 - b.x0) < near || Math.abs(g.box.x1 - b.x1) < near || Math.abs(g.box.y0 - b.y0) < near || Math.abs(g.box.y1 - b.y1) < near);
      const inTitle = drop.some((d) => !big.includes(d) && boxHits(d.box, boxGrow(g.box, near)));
      if (touch || inTitle) (drop.push(g), (again = true));
    }
  }
  // samotný obdélník je díl (deska 120 × 80 má skoro poměr listu): list se pozná podle razítka, dvojitého rámečku a rozměru papíru
  const title = drop.length - big.length;
  const paper = !!frameOf([W * u, H * u]);
  if (!(title >= 3 || (paper && big.length >= 2))) return [];
  return drop;
}

/** jedna křivka výkresu → entita skici (elipsový oblouk a volná křivka jako hladká křivka body) */
function curveToSketch(c: Curve, f: (p: Vec2) => Vec2, k: number): SketchEntity {
  const id = uid();
  if (c.k === "line") return { id, type: "line", a: f(c.a), b: f(c.b) };
  if (c.k === "arc") {
    const [cx, cy] = f(c.c);
    if (Math.abs(c.sweep) >= TAU - 1e-9) return { id, type: "circle", cx, cy, r: c.r * k };
    return { id, type: "arc", a: f(polar(c.c, c.a0, c.r)), b: f(polar(c.c, c.a0 + c.sweep / 2, c.r)), c: f(polar(c.c, c.a0 + c.sweep, c.r)) };
  }
  if (c.k === "ell" && Math.abs(c.t1 - c.t0) >= TAU - 1e-9) {
    const [cx, cy] = f(c.c);
    return { id, type: "ellipse", cx, cy, rx: Math.hypot(c.u[0], c.u[1]) * k, ry: Math.hypot(c.v[0], c.v[1]) * k, angle: deg(angleOf(c.u)) };
  }
  const [t0, t1] = cRange(c);
  const n = c.k === "ell" ? Math.max(6, Math.ceil(Math.abs(t1 - t0) / (Math.PI / 12))) : Math.min(120, Math.max(8, (c.ctrl.length - c.deg) * 6));
  const points = Array.from({ length: n + 1 }, (_, i) => f(cPoint(c, t0 + ((t1 - t0) * i) / n)));
  const closed = dist(points[0], points[n]) < 1e-6;
  // body na kružnici (spline z jiného CADu) → oblouk, ať jde z obrysu brát rozměr
  const arc = !closed ? circle3(points[0], points[n >> 1], points[n]) : null;
  if (arc && points.every((p) => Math.abs(dist(p, arc.c) - arc.r) < 1e-4)) return { id, type: "arc", a: points[0], b: points[n >> 1], c: points[n] };
  if (points.every((p) => offLine(p, points[0], points[n]) < 1e-6) && !closed) return { id, type: "line", a: points[0], b: points[n] };
  return { id, type: "spline", points: closed ? points.slice(0, n) : points, closed };
}
const offLine = (p: Vec2, a: Vec2, b: Vec2) => Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / Math.max(1e-12, dist(a, b));

function keyOf(e: SketchEntity, q: (v: number) => number): string | null {
  const s = (a: Vec2, b: Vec2) => [`${q(a[0])},${q(a[1])}`, `${q(b[0])},${q(b[1])}`].sort().join(";");
  if (e.type === "line") return `l${s(e.a, e.b)}`;
  if (e.type === "circle") return `c${q(e.cx)},${q(e.cy)},${q(e.r)}`;
  if (e.type === "arc") return `a${s(e.a, e.c)};${q(e.b[0])},${q(e.b[1])}`;
  return null;
}

/** konce blíž než `gap` se srazí do jednoho bodu (průměr); vrací počet spojených míst, kde byla skutečná mezera */
function joinEnds(list: SketchEntity[], gap: number): number {
  type End = { p: Vec2; set: (p: Vec2) => void; own: number };
  const ends: End[] = [];
  list.forEach((e, own) => {
    if (e.type === "line") ends.push({ p: e.a, own, set: (p) => (e.a = p) }, { p: e.b, own, set: (p) => (e.b = p) });
    else if (e.type === "arc") ends.push({ p: e.a, own, set: (p) => (e.a = p) }, { p: e.c, own, set: (p) => (e.c = p) });
    else if (e.type === "spline" && !e.closed) ends.push({ p: e.points[0], own, set: (p) => (e.points = [p, ...e.points.slice(1)]) }, { p: e.points[e.points.length - 1], own, set: (p) => (e.points = [...e.points.slice(0, -1), p]) });
  });
  // čára kratší než mezera by se srazila do bodu: pro ni platí jen čtvrtina její délky
  let g = gap;
  for (const e of list) if (e.type === "line") g = Math.min(g, Math.max(1e-4, dist(e.a, e.b) / 4));
  const ids = clusterPoints(ends.map((e) => e.p), g);
  const by = new Map<number, End[]>();
  ends.forEach((e, i) => by.set(ids[i], [...(by.get(ids[i]) ?? []), e]));
  let joined = 0;
  for (const c of by.values()) {
    if (c.length < 2) continue;
    const far = Math.max(...c.map((e) => dist(e.p, c[0].p)));
    if (far === 0) continue;
    const p: Vec2 = far < 1e-7 ? c[0].p : [c.reduce((s, e) => s + e.p[0], 0) / c.length, c.reduce((s, e) => s + e.p[1], 0) / c.length];
    for (const e of c) e.set(p);
    if (far > 1e-3) joined++;
  }
  return joined;
}
