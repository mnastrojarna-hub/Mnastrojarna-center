/**
 * MO28-40: drobný souměrný profil na konci většího dílu (stromečkový zámek lopatky, rybinový čep) – v malém pohledu má souřadnicové
 * kóty natěsnané na pár milimetrech. Patří do zvětšeného detailu: šířky přes osu a úhly boků jen na jedné straně (ISO 129-1).
 *
 * Profil = řetěz krátkých hran, z nichž aspoň čtyři na každé straně osy jsou šikmé. Jen návrh; o listu rozhoduje `výkres auto`.
 */
import type { DrawingResult, PlacedView } from "../drawing";
import { uid, type DrawingAnnotation, type Vec2 } from "../types";
import type { Lin, Moved } from "../w27vykres/detail-crowd";
import type { PatternCrowd } from "./pattern-detail";

type Ang = PatternCrowd["angs"][number];
const E = 0.02;
const eq = (a: number, b: number) => Math.abs(a - b) < E;
const len = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const near = (a: Vec2, b: Vec2) => len(a, b) < E;
/** hrana delší než tohle [mm listu] se dá kótovat přímo v pohledu */
const SHORT = 15;
/** šikmých hran na jedné straně osy, aby šlo o profil */
const ENOUGH = 4;
/** kóty profilu blíž u sebe než výška řádku [mm listu] */
const TIGHT = 3.5;
type Edge = { a: Vec2; b: Vec2 };

const mine = (a: DrawingAnnotation) => a.type === "dim" && a.view !== "sheet" && a.placed !== "user" && (!!a.auto || !!a.filled) && !a.text && !a.tolerance;

export function profileCrowd(res: Pick<DrawingResult, "views">, anns: readonly DrawingAnnotation[]): PatternCrowd | null {
  for (const v of res.views) {
    if (!v.cam || !v.ents || v.brk?.length) continue;
    for (const chain of chains(v)) for (const k of [0, 1] as const) {
      const p = one(v, chain, k, anns);
      if (p) return p;
    }
  }
  return null;
}

/** souvislé řetězy krátkých viditelných hran */
function chains(v: PlacedView): Edge[][] {
  const short = (v.ents ?? []).filter((e): e is typeof e & { t: "line" } => e.t === "line" && !e.hidden && len(e.a, e.b) > 1e-3 && len(e.a, e.b) * v.s < SHORT && len(e.a, e.b) < 0.25 * Math.max(v.w, v.h));
  if (short.length > 400) return []; // ozubení, drážky po obvodu – ty řeší opakovaný profil
  const left = new Set(short);
  const out: Edge[][] = [];
  for (const s of short) {
    if (!left.delete(s)) continue;
    const g: Edge[] = [s];
    for (let i = 0; i < g.length; i++)
      for (const e of [...left])
        if ([e.a, e.b].some((p) => near(p, g[i].a) || near(p, g[i].b))) {
          left.delete(e);
          g.push(e);
        }
    out.push(g);
  }
  return out;
}

function one(v: PlacedView, chain: Edge[], k: 0 | 1, anns: readonly DrawingAnnotation[]): PatternCrowd | null {
  const o = 1 - k;
  const tilted = chain.filter((e) => !eq(e.a[0], e.b[0]) && !eq(e.a[1], e.b[1]));
  if (tilted.length < 2 * ENOUGH) return null;
  const pts: Vec2[] = [];
  for (const p of tilted.flatMap((e) => [e.a, e.b])) if (!pts.some((q) => near(p, q))) pts.push(p);
  const ks = pts.map((p) => p[k]);
  const C = (Math.min(...ks) + Math.max(...ks)) / 2;
  if (!pts.every((p) => pts.some((q) => eq(q[k], 2 * C - p[k]) && eq(q[o], p[o])))) return null;
  // osa profilu = osa souměrnosti dílu (jinak by k ní chyběla poloha)
  const mid = [v.x0 + v.w / 2, v.y0 + v.h / 2][k];
  if (!eq(C, mid)) return null;
  const half = tilted.filter((e) => (e.a[k] + e.b[k]) / 2 < C - E).sort((p, q) => p.a[o] + p.b[o] - q.a[o] - q.b[o]);
  if (half.length < ENOUGH) return null;
  // kóty pohledu, které profil měří; musí být natěsnané, jinak je list čitelný i bez detailu
  const at = (q: Vec2) => pts.some((p) => near(p, q));
  const drop = anns.filter((a) => {
    if (a.view !== v.key || a.type !== "dim" || !mine(a)) return false;
    if (a.kind === "angle") return at(a.a) || at(a.b);
    if (a.kind !== "horizontal" && a.kind !== "vertical") return false;
    return "ord" in a && a.ord ? at((a as Lin).b) : at((a as Lin).a) && at((a as Lin).b);
  });
  const across = drop.flatMap((a) => (a.type === "dim" && a.kind === (k ? "vertical" : "horizontal") ? [(a as Lin).b[k]] : [])).sort((p, q) => p - q);
  if (across.filter((c, i) => i && (c - across[i - 1]) * v.s < TIGHT).length < ENOUGH) return null;
  const widths = [...new Set(pts.filter((q) => q[k] - C > 0.05).map((q) => Math.round((q[k] - C) * 1000) / 1000))].sort((a, b) => a - b);
  if (!widths.length) return null;
  const items = widths.map((c): Moved => {
    const a = { id: uid(), view: v.key, type: "dim", kind: k ? "vertical" : "horizontal", a: [0, 0], b: [0, 0], offset: 0, filled: true, by: "agent" } as unknown as Lin;
    a.a[k] = C - c;
    a.b[k] = C + c;
    return { a, k, c: [C - c, C + c] };
  });
  // úhel boku od osy profilu; rameno osy vychází z konce hrany
  const angs = half.map((e): Ang => {
    const d = Math.sign(e.b[o] - e.a[o]);
    const b2: Vec2 = [...e.a];
    b2[o] += 0.5 * d;
    const u: Vec2 = [(e.b[0] - e.a[0]) / len(e.a, e.b), (e.b[1] - e.a[1]) / len(e.a, e.b)];
    u[o] += d;
    return { id: uid(), view: v.key, type: "dim", kind: "angle", a: [...e.a], b: [...e.b], a2: [...e.a], b2, ang: Math.round((Math.atan2(u[1], u[0]) * 18000) / Math.PI) / 100, offset: 12, filled: true, by: "agent", arms: ["e", "h"] } as unknown as Ang;
  });
  const lineAt = (t: number): Vec2 => (k ? [t, C] : [C, t]);
  const [l0, l1] = k ? [v.x0, v.x0 + v.w] : [v.y0, v.y0 + v.h];
  const axis = { id: uid(), view: v.key, type: "centerline", a: lineAt(l0 - 3 / v.s), b: lineAt(l1 + 3 / v.s), filled: true, by: "agent" } as unknown as DrawingAnnotation;
  const c: Vec2 = [0, 0];
  c[k] = C;
  const os = pts.map((p) => p[o]);
  c[o] = (Math.min(...os) + Math.max(...os)) / 2;
  const shortest = Math.min(...half.map((e) => len(e.a, e.b)));
  return { x: { view: v.key, items, pts, c, r: Math.max(...pts.map((q) => len(q, c))), min: Math.min(2 * widths[0], 0.4 * shortest), gap: Infinity }, angs, drop, axis };
}
