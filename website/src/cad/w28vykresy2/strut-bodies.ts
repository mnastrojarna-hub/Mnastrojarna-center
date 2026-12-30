/**
 * Vlna 28 (MO28-48): tělesa žeber a ramen pro řez výkresu. Kernel-ops je připraví jednou pro těleso listu (`výkres auto` kreslí
 * tentýž řez mnohokrát), řez si je vezme podle tělesa. U sestavy se berou jen díly, kterými rovina řezu A–A prochází.
 */
import type * as r from "replicad";
import { flattenLeaves, matrixToPlacement } from "../asm-flatten";
import type { DrawingOptions, SectionOpt } from "../drawing";
import { SECTION_AXIS } from "../drawing-section";
import type { FaceLoops } from "../drawing-views";
import type { CadDoc, Vec2 } from "../types";
import { quiet } from "../w28hlaseni/quiet";
import { placed } from "../w28start/placed";
import { ribHatch, ribsOf, ribThickness, withoutRibs, type RibPlane, type Ribs } from "../w26vykres/ribs";

type Shape = r.Shape3D;
type Build = (d: CadDoc) => Promise<Shape | null>;
/** díl sestavy na svém místě: celý a rozdělený na žebra a zbytek */
export type PlacedRibs = { name: string; full: Shape; ribs: Ribs };

const parts = new WeakMap<object, Ribs | null>();
const asms = new WeakMap<object, Map<string, PlacedRibs | null>>();

export const partRibs = (shape: object): Ribs | null => parts.get(shape) ?? null;
export function asmStruts(shape: object, sec: SectionOpt): PlacedRibs[] {
  const k = SECTION_AXIS[sec.plane];
  return [...(asms.get(shape)?.values() ?? [])].filter((x): x is PlacedRibs => !!x && x.full.boundingBox.bounds[0][k] < sec.offset && x.full.boundingBox.bounds[1][k] > sec.offset);
}

async function split(doc: CadDoc, body: Shape, build: Build): Promise<Ribs | null> {
  const bare = withoutRibs(doc);
  const b = bare && (await build(bare).catch((bug) => quiet(bug, "strut-bodies.split", null)));
  return b ? ribsOf(body, b, ribThickness(doc)) : null;
}

/** připraví žebra a ramena tělesa listu; list bez řezu nic nestaví */
export async function prepareStruts(body: Shape, dd: CadDoc, opts: Partial<DrawingOptions> | undefined, build: Build): Promise<void> {
  if (!opts?.section && !opts?.cuts?.length && !opts?.brokenOut?.length) return;
  if (dd.kind !== "assembly") {
    if (!parts.has(body)) parts.set(body, await split(dd, body, build));
    return;
  }
  if (!opts.section) return;
  const k = SECTION_AXIS[opts.section.plane];
  // odsazení řezu smí být po normále i v souřadnici: připraví se díly, kterými prochází kterákoli z obou poloh
  const at = [opts.section.offset, -opts.section.offset];
  let memo = asms.get(body);
  if (!memo) asms.set(body, (memo = new Map()));
  const bySource = new Map<string, Promise<{ full: Shape; ribs: Ribs } | null>>();
  for (const l of flattenLeaves(dd)) {
    if (l.hidden || memo.has(l.id) || l.comp.source.kind !== "part" || l.comp.section === "whole") continue;
    const doc = l.comp.source.doc;
    if (!withoutRibs(doc)) continue;
    const at0 = matrixToPlacement(l.matrix);
    const full0 = await build(doc);
    if (!full0) continue;
    const full = placed(full0, at0);
    const [lo, hi] = full.boundingBox.bounds;
    if (!at.some((v) => lo[k] < v && hi[k] > v)) continue;
    let p = bySource.get(l.key);
    if (!p) bySource.set(l.key, (p = split(doc, full0, build).then((ribs) => (ribs ? { full: full0, ribs } : null))));
    const x = await p;
    memo.set(l.id, x && { name: l.comp.name, full, ribs: { t: x.ribs.t, bare: placed(x.ribs.bare, at0), solids: x.ribs.solids.map((s) => placed(s, at0)) } });
  }
}

type Sec = { view: { polys: { layer: string; pts: Vec2[] }[] }; loops: FaceLoops; loopSolid?: number[]; whole?: { name: string; polys: Vec2[][] }[] };
const box = (f: Vec2[][]): number[] => {
  const q = f.flat();
  return [Math.min(...q.map((p) => p[0])), Math.min(...q.map((p) => p[1])), Math.max(...q.map((p) => p[0])), Math.max(...q.map((p) => p[1]))];
};

/** Řez sestavy: řezné plochy dílu s podélně říznutými rameny nahradí plochy bez ramen; vzor šraf dílu zůstane. */
export function strutsInAsm<T extends Sec>(full: T, list: readonly PlacedRibs[], plane: RibPlane, cut: (s: Shape) => FaceLoops | null): T {
  let out = full;
  for (const g of list) {
    const x = ribHatch(out.view.polys, g.ribs, [plane], cut);
    if (!x) continue;
    const own = (cut(g.full) ?? []).map(box);
    const mine = out.loops.map((f) => ((b) => own.some((o) => o.every((v, i) => Math.abs(v - b[i]) < 0.02)))(box(f)));
    const first = mine.indexOf(true);
    if (first < 0) continue; // díl v řezu není (zůstal celý)
    const solid = out.loopSolid?.[first] ?? 0;
    const keep = <V>(l: readonly V[]) => l.filter((_, i) => !mine[i]);
    out = {
      ...out,
      loops: [...keep(out.loops), ...x.loops],
      ...(out.loopSolid ? { loopSolid: [...keep(out.loopSolid), ...x.loops.map(() => solid)] } : {}),
      whole: [...(out.whole ?? []), x.whole],
      view: { ...out.view, polys: [...out.view.polys, ...x.lines.map((pts) => ({ layer: "visible", pts }))] },
    };
  }
  return out;
}
