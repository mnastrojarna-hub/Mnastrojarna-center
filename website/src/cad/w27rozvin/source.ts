/** Vlna 27 (RZ27-05) – data prvku „Stáčený tvar“ z dokumentu: profil vázy ze skici (osa = svislá osa skici) → tabulka výška × průměr. */
import { tr } from "../i18n";
import { arcPoints, splinePoints } from "../sketch";
import type { CadDoc, Feature, SketchEntity, Vec2 } from "../types";
import { d2 } from "./geom";
import { fmt, shapeLabel, type ShapeId } from "./spec";

export const SHAPE_EXT = "sheet.shape";
type SketchF = Extract<Feature, { type: "sketch" }>;
export type ShapeF = Extract<Feature, { type: "ext" }>;

/** profil ze skici: řetěz čar zdola nahoru, vzdálenost od svislé osy = poloměr */
export function profileOfSketch(ents: readonly SketchEntity[]): { points: [number, number][]; straight: boolean } {
  const runs: Vec2[][] = [];
  let straight = true;
  for (const e of ents) {
    if (e.construction || e.type === "point") continue;
    if (e.type === "line") runs.push([e.a, e.b]);
    else if (e.type === "polyline" && !e.closed) runs.push(e.points);
    else if (e.type === "arc") (runs.push(arcPoints(e.a, e.b, e.c, 96)), (straight = false));
    else if (e.type === "spline" && !e.closed) (runs.push(splinePoints(e.points, false, 48)), (straight = false));
    else throw new Error(tr("Profil ze skici: nakreslete jen otevřenou čáru od spodku k vršku (úsečky, oblouky, křivku) – uzavřený tvar nejde stočit kolem osy."));
  }
  if (!runs.length) throw new Error(tr("Profil ze skici: skica je prázdná – nakreslete čáru od spodku k vršku, svislá osa skici je osa tvaru."));
  // pospojovat konce
  let chain = runs.shift()!.slice();
  while (runs.length) {
    const [s, e] = [chain[0], chain[chain.length - 1]];
    const i = runs.findIndex((r) => [r[0], r[r.length - 1]].some((p) => d2(p, s) < 1e-3 || d2(p, e) < 1e-3));
    if (i < 0) throw new Error(tr("Profil ze skici: čáry na sebe nenavazují – spojte jejich konce."));
    const r = runs.splice(i, 1)[0];
    if (d2(r[0], e) < 1e-3) chain = [...chain, ...r.slice(1)];
    else if (d2(r[r.length - 1], e) < 1e-3) chain = [...chain, ...r.slice(0, -1).reverse()];
    else if (d2(r[r.length - 1], s) < 1e-3) chain = [...r.slice(0, -1), ...chain];
    else chain = [...r.slice(1).reverse(), ...chain];
  }
  if (chain[0][1] > chain[chain.length - 1][1]) chain.reverse();
  const side = Math.sign(chain.reduce((s, p) => s + p[0], 0)) || 1;
  if (chain.some((p) => p[0] * side < -1e-6)) throw new Error(tr("Profil ze skici: čára přechází přes svislou osu – celý profil musí ležet na jedné straně osy."));
  const z0 = chain[0][1];
  for (let i = 1; i < chain.length; i++) if (chain[i][1] <= chain[i - 1][1] + 1e-9) throw new Error(tr("Profil ze skici: čára musí zdola nahoru pořád stoupat (u výšky {0} mm neroste) – vodorovné a převislé části rozdělte do dalšího tvaru.", fmt(chain[i][1] - z0)));
  return { points: chain.map((p): [number, number] => [p[1] - z0, Math.max(0, 2 * p[0] * side)]), straight };
}

/** data prvku s profilem ze skici převedeným na tabulku průměrů */
export function resolveShape(data: Record<string, unknown>, sketch: (id: string) => SketchF | undefined): Record<string, unknown> {
  if (data.shape !== "vaza" || !data.sketchId) return data;
  const sk = sketch(String(data.sketchId));
  if (!sk) throw new Error(tr("Profil ze skici: skica není před prvkem v historii – vyberte ji znovu."));
  const p = profileOfSketch(sk.entities);
  return { ...data, points: p.points, curve: p.straight ? "line" : "smooth" };
}
export const sketchOf = (doc: CadDoc) => (id: string) => doc.features.find((f): f is SketchF => f.type === "sketch" && (f.id === id || f.name === id));
export const isShapeF = (f: Feature): f is ShapeF => f.type === "ext" && f.ext === SHAPE_EXT;
export const shapesOf = (doc: CadDoc): ShapeF[] => doc.features.filter((f): f is ShapeF => isShapeF(f) && !f.suppressed);
export const shapeSummary = (f: Feature): string => (isShapeF(f) ? shapeLabel((f.data?.shape ?? "valec") as ShapeId) : "");
