/**
 * Vlna 25 kolo 6 (stopa replay, nález cizí T04/4): oblouk proložený PRŮSEČNICÍ dvou analytických ploch není oblouk dílu.
 *
 * Svislá díra Ø8 skrz kuželovou plochu náboje: průsečnice válce a kužele je prostorová křivka, její průmět v předním pohledu
 * se vešel do tolerance kružnice a projekce z ní udělala „oblouk proložený obrysem“ (`fit`) R10,664 se středem mimo cokoli
 * na dílu. R16 pak chtělo značku a polohu středu ve dvou osách (✗ drawing.arc-center, export odmítnut) a `výkres dokótovat`
 * to nevyřešilo – agent musel kótovat nesmyslný střed.
 *
 * Proložený oblouk, který nevysvětlí žádná analytická plocha tělesa (drawing-free-arcs.ts `arcExplained`: válec / kužel /
 * anuloid s osou ve směru pohledu, průřez anuloidu, kruhová hrana roviny, koule …), je i na dílu BEZ plochy volného tvaru
 * jen kus průsečnice: dostane `free` (R16 ho nekontroluje) a `xcurve` (v `výkres stav` se počítá zvlášť – „průsečnice ploch“).
 * Díl s plochou volného tvaru řeší `markFreeArcs` (beze změny).
 */
import type { PlacedView } from "../drawing";
import type { PartGeom } from "../drawing-dims-geom";
import type { Vec3 } from "../types";
import { arcExplained } from "../drawing-free-arcs";
import { isFreeform } from "../dim-freeform";
import { viewArcs } from "../drawing-centers";

const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/**
 * KT28-10: řez kulového rohu rovinou (zaoblený kvádr proříznutý kapsou) – kružnice menší než koule. Určuje ji R zaoblení a poloha
 * roviny, vlastní střed se nekótuje.
 */
function ballCut(cam: { d: Vec3; x: Vec3 }, e: { c: readonly number[]; r: number; da: number }, g: PartGeom): boolean {
  if (Math.abs(e.da) > 2 * Math.PI - 1e-6) return false;
  const up = [cam.d[1] * cam.x[2] - cam.d[2] * cam.x[1], cam.d[2] * cam.x[0] - cam.d[0] * cam.x[2], cam.d[0] * cam.x[1] - cam.d[1] * cam.x[0]];
  if (!(g.others ?? []).some((o) => o.ball && e.r < o.ball.r - 0.01 && Math.hypot(dot(o.ball.c, cam.x) - e.c[0], -dot(o.ball.c, up) - e.c[1]) < 0.01)) return false;
  return !arcExplained(cam, { c: [e.c[0], e.c[1]], r: e.r }, { ...g, others: [], planes: [] });
}

type A = { c: readonly number[]; r: number; a0: number; da: number };
/** průmět bodu do pohledu */
const flat = (cam: { d: Vec3; x: Vec3 }, p: Vec3): [number, number] => {
  const up = [cam.d[1] * cam.x[2] - cam.d[2] * cam.x[1], cam.d[2] * cam.x[0] - cam.d[0] * cam.x[2], cam.d[0] * cam.x[1] - cam.d[1] * cam.x[0]];
  return [dot(p, cam.x), -dot(p, up)];
};
const at = (q: [number, number], c: readonly number[], tol = 0.02) => Math.hypot(q[0] - c[0], q[1] - c[1]) <= tol;

type Corners = { r: number[]; q: [number, number][] };
const corners = new WeakMap<PartGeom, Map<string, Corners>>();
/**
 * Vnější válce ve směru pohledu tečné ke dvěma různoběžným rovinám (zaoblené rohy) a jejich střed v pohledu. Na oblouku nezávisí –
 * hledají se jednou na pohled: disk se 118 drážkami má tisíce oblouků, válců i rovin a ptal se na každou trojici (VE28-16, 56 s).
 */
function cornersIn(cam: { d: Vec3; x: Vec3 }, g: PartGeom): Corners {
  const by = corners.get(g) ?? new Map<string, Corners>();
  corners.set(g, by);
  const k = [...cam.d, ...cam.x].join();
  let out = by.get(k);
  if (out) return out;
  by.set(k, (out = { r: [], q: [] }));
  for (const c of g.cyls) {
    if (!c.ext || Math.abs(dot(c.dir, cam.d)) < 0.999) continue;
    const ns = g.planes.filter((p) => Math.abs(dot(p.n, c.dir)) < 1e-4 && Math.abs(p.n[0] * (p.c[0] - c.p[0]) + p.n[1] * (p.c[1] - c.p[1]) + p.n[2] * (p.c[2] - c.p[2]) - c.r) < 0.01).map((p) => p.n);
    if (!ns.some((a) => ns.some((b) => Math.abs(dot(a, b)) < 0.999))) continue;
    out.r.push(c.r);
    out.q.push(flat(cam, c.p));
  }
  return out;
}

/**
 * KT28-10: oříznuté oblouky, jejichž střed určuje sám tvar a ne kóta:
 * - zaoblení hrany mezi dvěma stěnami, které kus oblouku ztratilo pod dírou nebo kapsou (válcová plocha tečná ke dvěma rovinám),
 * - další kuličky / kolíčky téhož věnce (kulové plochy stejného poloměru na společné kružnici) – polohu nese první z nich,
 * - boční zaoblení zubů řetězového kola (`sides`; norma, tabulka ozubení).
 */
function shapeArc(cam: { d: Vec3; x: Vec3 }, e: A, g: PartGeom): boolean {
  const { r, q } = cornersIn(cam, g);
  for (let i = 0; i < r.length; i++) if (Math.abs(r[i] - e.r) <= 0.01 && at(q[i], e.c)) return true;
  const balls = (g.others ?? []).flatMap((o) => (o.ball && Math.abs(o.ball.r - e.r) < 0.01 ? [o.ball.c] : [])).filter((c, i, l) => l.findIndex((q) => Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]) < 0.01) === i);
  if (balls.length < 3) return false;
  const m = [0, 1, 2].map((k) => balls.reduce((s, b) => s + b[k], 0) / balls.length);
  const d = balls.map((b) => Math.hypot(b[0] - m[0], b[1] - m[1], b[2] - m[2]));
  if (Math.max(...d) - Math.min(...d) > 0.02) return false;
  // první kulička = ta, která leží na ose modelu z těžiště věnce (výchozí prvek pole), jinak první v pořadí
  const off = (b: Vec3) => Math.min(...[0, 1, 2].map((k) => Math.hypot(...[0, 1, 2].filter((j) => j !== k).map((j) => b[j] - m[j]))));
  const lead = balls.reduce((x, b) => (off(b) < off(x) - 0.01 ? b : x));
  return balls.some((b) => b !== lead && at(flat(cam, b), e.c)) && !at(flat(cam, lead), e.c);
}

export function markCurveArcs(views: PlacedView[], g: PartGeom | undefined, sides: readonly number[] = []): PlacedView[] {
  if (!g || (g.others ?? []).some(isFreeform)) return views;
  return views.map((v0) => {
    const cam = v0.cam;
    let v = v0;
    if (cam && v0.ents?.some((e) => e.t === "arc" && !e.free)) {
      const open = viewArcs(v0.ents, 0).filter((a) => a.kind !== "fillet" && shapeArc(cam, a, g));
      const tooth = (r: number) => sides.some((q) => Math.abs(q - r) <= 1e-3 * q);
      if (open.length || sides.length) v = { ...v0, ents: v0.ents.map((e) => (e.t === "arc" && !e.free && ((Math.abs(e.da) < 6.28 && tooth(e.r)) || open.some((a) => a.r === e.r && at(a.c as [number, number], e.c, 1e-6) && a.a0 === e.a0)) ? { ...e, free: true as const, xcurve: true as const } : e)) };
    }
    if (!v.cam || !v.ents?.some((e) => e.t === "arc" && !e.free && (e.fit || g.others?.some((o) => o.ball)))) return v;
    let hit = false;
    const ents = v.ents.map((e) => {
      if (e.t !== "arc" || e.free || (!ballCut(v.cam!, e, g) && (!e.fit || arcExplained(v.cam!, e, g)))) return e;
      hit = true;
      return { ...e, free: true as const, xcurve: true as const };
    });
    return hit ? { ...v, ents } : v;
  });
}
