/** OP28: prvek smí použít jen vybrané křivky náčrtu (`curves`); prázdný nebo chybějící výběr = celý náčrt. */
import type { Feature, SketchEntity } from "../types";

export type SketchF = Extract<Feature, { type: "sketch" }>;

export function chosenEntities(entities: SketchEntity[], curves?: string[]): SketchEntity[] {
  if (!curves?.length) return entities;
  const on = new Set(curves);
  return entities.filter((e) => on.has(e.id));
}

/** Náčrt, jak ho vidí prvek: jen křivky, které má vybrané. */
export function chosenSketch(sk: SketchF, curves?: string[]): SketchF {
  return curves?.length ? { ...sk, entities: chosenEntities(sk.entities, curves) } : sk;
}

/** Profil prvku, jak ho prvek opravdu použil (kóty a kontroly výkresu nesmějí brát nevybrané křivky). */
export function usedSketch(features: readonly Feature[], f: Feature): SketchF | undefined {
  const id = (f as { sketchId?: string }).sketchId;
  const sk = features.find((x): x is SketchF => x.type === "sketch" && x.id === id);
  return sk && chosenSketch(sk, (f as { curves?: string[] }).curves);
}
