/**
 * VE28-02: list sestavy s desítkami tisíc součástí nese statisíce čar. Jako objekty se ve zprávě z vlákna jádra rozbalovaly najednou
 * a okno stálo 2–3 s. Holé hrany pohledů a hrany pro kóty proto jedou jako přenosná pole čísel; klient z nich tytéž objekty složí po
 * kouscích, rovnou je zařadí do mřížky pro kontrolu překryvů a spočítá obrysy pohledů (seg-index.ts).
 */
import type { DrawingResult, PlacedView, Poly, ViewEnt } from "../drawing";
import type { PolyArc } from "../drawing-arcs";
import type { Vec2 } from "../types";
import { BIG_SHEET } from "./big-sheet";
import { breathe } from "./breathe";
import { isBareEdge, keepHull, keepIndex, pushEnt, SegIndex } from "./seg-index";

/** `kind[i]`: 0 = položka je v seznamu ostatních, jinak pořadí společných vlastností + 1 */
type Bag = { kind: Uint16Array; same: string[]; num: Float64Array };
export type SheetPack = { polys: Bag & { /** bodů čáry */ count: Uint32Array }; ents: (Bag | null)[] };
export type PackedDrawing = DrawingResult & { pack?: SheetPack };

const MAX_KINDS = 65_000;
/** společné vlastnosti (bez čísel polohy) → pořadí ve slovníku; 0 = slovník je plný */
function dictionary() {
  const at = new Map<string, number>();
  const same: string[] = [];
  return { same, of: (rest: object): number => {
    const k = JSON.stringify(rest);
    let i = at.get(k);
    if (i === undefined && same.length < MAX_KINDS) at.set(k, (i = same.push(k)));
    return i ?? 0;
  } };
}

/** zabalí velký list; malý vrátí beze změny */
export function packSheet(d: DrawingResult): { result: PackedDrawing; transfer: Transferable[] } {
  if (d.polys.length < BIG_SHEET) return { result: d, transfer: [] };
  const n = d.polys.length;
  const kind = new Uint16Array(n);
  const count = new Uint32Array(n);
  const dict = dictionary();
  let size = 0;
  const rest: Poly[] = [];
  d.polys.forEach((p, i) => {
    if (isBareEdge(p)) {
      const { pts, arc, ...x } = p;
      kind[i] = dict.of(arc ? { ...x, arc: 1 } : x);
      if (kind[i]) {
        count[i] = pts.length;
        size += 2 * pts.length + (arc ? 5 : 0);
        return;
      }
    }
    rest.push(p);
  });
  const num = new Float64Array(size);
  let at = 0;
  d.polys.forEach((p, i) => {
    if (!kind[i]) return;
    for (const q of p.pts) [num[at], num[at + 1]] = q, (at += 2);
    if (p.arc) num.set([p.arc.c[0], p.arc.c[1], p.arc.r, p.arc.a0, p.arc.da], at), (at += 5);
  });
  const bags = d.views.map((v) => (v.ents && v.ents.length >= BIG_SHEET / 4 ? packEnts(v.ents) : null));
  const pack: SheetPack = { polys: { kind, same: dict.same, num, count }, ents: bags.map((b) => b?.bag ?? null) };
  const views = d.views.map((v, i) => (bags[i] ? { ...v, ents: bags[i]!.rest } : v));
  const transfer = [kind.buffer, count.buffer, num.buffer, ...pack.ents.flatMap((b) => (b ? [b.kind.buffer, b.num.buffer] : []))] as Transferable[];
  return { result: { ...d, polys: rest, views, pack }, transfer };
}
function packEnts(ents: readonly ViewEnt[]): { bag: Bag; rest: ViewEnt[] } {
  const kind = new Uint16Array(ents.length);
  const num = new Float64Array(5 * ents.length);
  const dict = dictionary();
  const rest: ViewEnt[] = [];
  let at = 0;
  ents.forEach((e, i) => {
    if (e.t === "line") {
      const { a, b, ...x } = e;
      if ((kind[i] = dict.of(x))) return num.set([a[0], a[1], b[0], b[1]], at), void (at += 4);
    } else {
      const { c, r, a0, da, ...x } = e;
      if ((kind[i] = dict.of(x))) return num.set([c[0], c[1], r, a0, da], at), void (at += 5);
    }
    rest.push(e);
  });
  return { bag: { kind, same: dict.same, num: num.slice(0, at) }, rest };
}

/** po kolika položkách se hlídá čas */
const STEP = 512;
/** složí list zpátky; mezi kousky předává řízení oknu */
export async function unpackSheet(d: PackedDrawing): Promise<DrawingResult> {
  const { pack, ...out } = d;
  if (!pack) return d;
  const { annToSheet, convexHull } = await import("../drawing");
  const polys: Poly[] = [];
  const bare: Poly[] = [];
  const index = new SegIndex();
  {
    const { kind, same, num, count } = pack.polys;
    const like = same.map((s) => JSON.parse(s) as Omit<Poly, "pts" | "arc"> & { arc?: 1 });
    let [at, r] = [0, 0];
    for (let i = 0; i < kind.length; i++) {
      if (i % STEP === 0) await breathe();
      if (!kind[i]) {
        polys.push(d.polys[r++]);
        continue;
      }
      const { arc, ...x } = like[kind[i] - 1];
      const pts: Vec2[] = new Array<Vec2>(count[i]);
      for (let k = 0; k < count[i]; k++, at += 2) pts[k] = [num[at], num[at + 1]];
      const p: Poly = { ...x, pts };
      if (arc) (p.arc = arcAt(num, at)), (at += 5);
      polys.push(p);
      bare.push(p);
      index.addPoly(p);
    }
  }
  keepIndex(bare, index);
  const views: PlacedView[] = [];
  for (const [n, v] of d.views.entries()) {
    const bag = pack.ents[n];
    if (!bag) {
      views.push(v);
      continue;
    }
    const like = bag.same.map((s) => JSON.parse(s) as { t: ViewEnt["t"]; hidden?: boolean });
    const ents: ViewEnt[] = [];
    let [at, r] = [0, 0];
    // obrys po částech: obal obalů je týž jako obal všech bodů
    let hull: Vec2[] = [];
    let pts: Vec2[] = [];
    const S = (q: Vec2) => annToSheet([v], v.key, q);
    for (let i = 0; i < bag.kind.length; i++) {
      if (i % STEP === 0) await breathe();
      if (pts.length > 4096) [hull, pts] = [convexHull([...hull, ...pts]), []];
      let e: ViewEnt;
      if (!bag.kind[i]) e = v.ents![r++];
      else {
        const x = like[bag.kind[i] - 1];
        if (x.t === "line") (e = { ...x, a: [bag.num[at], bag.num[at + 1]], b: [bag.num[at + 2], bag.num[at + 3]] } as ViewEnt), (at += 4);
        else (e = { ...x, ...arcAt(bag.num, at) } as ViewEnt), (at += 5);
      }
      ents.push(e);
      if (!e.hidden) pushEnt(e, S, pts);
    }
    const w: PlacedView = { ...v, ents };
    hull = convexHull([...hull, ...pts]);
    if (hull.length > 2) keepHull(w, hull);
    views.push(w);
  }
  await breathe();
  return { ...out, polys, views };
}
const arcAt = (n: Float64Array, i: number): PolyArc => ({ c: [n[i], n[i + 1]], r: n[i + 2], a0: n[i + 3], da: n[i + 4] });
