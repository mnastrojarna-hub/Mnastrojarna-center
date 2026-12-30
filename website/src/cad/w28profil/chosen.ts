/** OP28: prvek smí použít jen vybrané křivky skici (`curves`); prázdný nebo chybějící výběr = celá skica. */
import { tr } from "../i18n";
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

/** Jako `chosenSketch` pro stavbu tělesa: křivka, která ve skici už není, je chyba s radou, ne tiše jiný tvar. */
export function buildSketch(sk: SketchF, curves?: string[]): SketchF {
  const has = new Set(sk.entities.map((e) => e.id));
  const gone = (curves ?? []).filter((c) => !has.has(c));
  if (gone.length) throw new Error(tr("Vybrané křivky {0} ve skici „{1}“ nejsou (má {2}) – vyberte je v prvku znovu.", gone.join(", "), sk.name, sk.entities.slice(0, 12).map((e) => e.id).join(", ") + (sk.entities.length > 12 ? "…" : "")));
  return chosenSketch(sk, curves);
}

/** Profil prvku, jak ho prvek opravdu použil (kóty a kontroly výkresu nesmějí brát nevybrané křivky). */
export function usedSketch(features: readonly Feature[], f: Feature): SketchF | undefined {
  const id = (f as { sketchId?: string }).sketchId;
  const sk = features.find((x): x is SketchF => x.type === "sketch" && x.id === id);
  return sk && chosenSketch(sk, (f as { curves?: string[] }).curves);
}
