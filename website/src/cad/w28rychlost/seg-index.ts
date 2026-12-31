/**
 * Úsečky geometrie pohledů v mřížce (rychlý dotaz obdélník → úsečky) a paměť pro listy velkých sestav: hrany pohledů takového listu
 * se zařadí jednou po kouscích při převzetí z jádra (big-pack.ts) a kontrola překryvů pak prochází jen zbytek listu (VE28-02).
 */
import type { Poly, ViewEnt } from "../drawing";
import type { Vec2 } from "../types";
import { BIG_SHEET } from "./big-sheet";

type Box = [number, number, number, number];
type Seg = [Vec2, Vec2];

export class SegIndex {
  private readonly C = 10;
  private cells = new Map<number, number[]>();
  readonly long: Seg[] = [];
  readonly segs: Seg[] = [];
  add(a: Vec2, b: Vec2) {
    const i = this.segs.push([a, b]) - 1;
    const x0 = Math.floor(Math.min(a[0], b[0]) / this.C);
    const x1 = Math.floor(Math.max(a[0], b[0]) / this.C);
    const y0 = Math.floor(Math.min(a[1], b[1]) / this.C);
    const y1 = Math.floor(Math.max(a[1], b[1]) / this.C);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > 400) {
      this.long.push([a, b]);
      return; // dlouhé úsečky (rám, osy) – geometrie pohledu je krátká
    }
    for (let gx = x0; gx <= x1; gx++)
      for (let gy = y0; gy <= y1; gy++) {
        const k = gx * 65536 + gy;
        const l = this.cells.get(k);
        if (l) l.push(i);
        else this.cells.set(k, [i]);
      }
  }
  addPoly(p: Pick<Poly, "pts">) {
    for (let i = 0; i + 1 < p.pts.length; i++) this.add(p.pts[i], p.pts[i + 1]);
  }
  near(b: Box): Seg[] {
    const out = new Set<number>();
    for (let gx = Math.floor(b[0] / this.C); gx <= Math.floor(b[2] / this.C); gx++)
      for (let gy = Math.floor(b[1] / this.C); gy <= Math.floor(b[3] / this.C); gy++) for (const i of this.cells.get(gx * 65536 + gy) ?? []) out.add(i);
    return [...out].map((i) => this.segs[i]);
  }
}

/** holá hrana pohledu: žádná kóta, značka ani výplň – kontrolu překryvů zajímá jen její poloha */
export const isBareEdge = (p: Poly): boolean => (p.layer === "visible" || p.layer === "thin") && p.u === undefined && !p.fill && !p.img && !p.sym && !p.rev;

type Warm = { list: Poly[]; index: SegIndex };
const warm = new WeakMap<Poly, Warm>();
/** zapamatuje zařazené hrany listu (`list` = holé hrany v pořadí listu) */
export const keepIndex = (list: Poly[], index: SegIndex): void => void (list.length && warm.set(list[0], { list, index }));

/** hrany velkého listu už zařazené v mřížce a zbytek čar listu; null = malý list nebo jiné hrany (počítá se celý) */
export function splitSheet(polys: readonly Poly[]): { index: SegIndex; rest: Poly[] } | null {
  if (polys.length < BIG_SHEET) return null;
  let w: Warm | undefined;
  let at = 0;
  const rest: Poly[] = [];
  for (const p of polys) {
    w ??= warm.get(p);
    if (w && p === w.list[at]) at++;
    else rest.push(p);
  }
  return w && at === w.list.length ? { index: w.index, rest } : null;
}

const hulls = new WeakMap<readonly ViewEnt[], { at: string; hull: Vec2[] }>();
type Place = { px: number; py: number; s: number; x0: number; y0: number };
const placeKey = (v: Place) => [v.px, v.py, v.s, v.x0, v.y0].join();
export const keepHull = (v: Place & { ents?: ViewEnt[] }, hull: Vec2[]): void => void (v.ents && hulls.set(v.ents, { at: placeKey(v), hull }));
export function hullOf(v: Place & { ents?: ViewEnt[] }): Vec2[] | undefined {
  const h = v.ents && hulls.get(v.ents);
  return h && h.at === placeKey(v) ? h.hull : undefined;
}

/** body hrany pohledu pro obrys (oblouk po dvanáctinách) */
export function pushEnt(e: ViewEnt, S: (q: Vec2) => Vec2, pts: Vec2[]): void {
  if (e.t === "line") pts.push(S(e.a), S(e.b));
  else for (let i = 0; i <= 12; i++) pts.push(S([e.c[0] + e.r * Math.cos(e.a0 + (e.da * i) / 12), e.c[1] + e.r * Math.sin(e.a0 + (e.da * i) / 12)]));
}
