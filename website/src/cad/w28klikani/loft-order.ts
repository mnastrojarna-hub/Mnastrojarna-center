/**
 * MO28-86: profily šablonování podle polohy. Lopatka z šesti řezů: poslední vybraná skica se dřív předvyplnila jako profil 1
 * a ostatní se musely naklikat ve správném pořadí. Teď se nabídnou všechny volné skici v rovnoběžných rovinách, seřazené.
 */
import { planeBasis } from "../defaults";
import type { CadDoc, Feature } from "../types";
import { sketchChoices } from "../w28profil/pick";

/** Volné skici v rovinách rovnoběžných s poslední z nich, po směru normály; v jedné rovině nebo jen jedna = []. */
export function loftOrder(doc: CadDoc, f: Feature): string[] {
  const free = sketchChoices(doc.features, f, false).filter((s) => s.entities.some((e) => !e.construction && e.type !== "point"));
  const last = free[free.length - 1];
  if (!last) return [];
  const n = planeBasis(last.plane).n;
  const at = free
    .map((s) => ({ s, b: planeBasis(s.plane) }))
    .filter(({ b }) => Math.abs(b.n[0] * n[0] + b.n[1] * n[1] + b.n[2] * n[2]) > 0.9999)
    .map(({ s, b }) => ({ id: s.id, h: b.origin[0] * n[0] + b.origin[1] * n[1] + b.origin[2] * n[2] }))
    .sort((a, b) => a.h - b.h);
  // dvě skici v jedné rovině nejsou dva řezy – který z nich platí, ví jen člověk
  if (at.length < 2 || at.some((x, i) => i > 0 && x.h - at[i - 1].h < 1e-6)) return [];
  return at.map((x) => x.id);
}

/** Nové šablonování: naposledy nakreslená skica není profil 1, když pod ní leží jiné řezy – pole pak čeká na výběr. */
export function withoutLastFirst(doc: CadDoc, f: Feature): Feature {
  if (f.type !== "loft" || f.sketchIds.length !== 1) return f;
  const order = loftOrder(doc, f);
  return order.length && order[0] !== f.sketchIds[0] ? { ...f, sketchIds: [] } : f;
}
