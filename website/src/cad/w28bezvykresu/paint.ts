/** Barvy podle tolerancí pro 3D okno, STEP a legendu – lehký modul bez jádra (obarvení počítá spec.ts `paintOf`). */
import { modelId } from "../doc-outputs";
import { shapeMemo } from "../doc-shape";
import type { CadDoc } from "../types";
import { specSig, tableOf } from "./sig";
import type { ColorRow } from "./table";

export type LegendRow = ColorRow & { faces: number[] };

/** obarvení patří nynějšímu modelu a jeho nynějším údajům? (jinak se nekreslí ani neexportuje – plochy už mohou znamenat něco jiného) */
export const paintFresh = (doc: CadDoc): boolean => !!doc.mbd?.on && !!doc.mbd.paint && doc.mbd.paint.sig === modelId(doc).sig && doc.mbd.paint.spec === specSig(doc);
export const paintStale = (doc: CadDoc): boolean => !!doc.mbd?.on && !paintFresh(doc);

const memo = shapeMemo<{ c: Record<number, string> | null }>();
/** barvy ploch podle tolerancí, nebo null (vypnuto / obarvení ze starší revize); týž dokument = týž objekt (3D okno nepřekresluje) */
export function mbdColors(doc: CadDoc): Record<number, string> | null {
  if (!doc.mbd?.on) return null;
  const hit = memo.get(doc);
  if (hit) return hit.c;
  let c: Record<number, string> | null = null;
  if (paintFresh(doc)) {
    const by = new Map(tableOf(doc).rows.map((r) => [r.id, r.color]));
    c = Object.fromEntries(Object.entries(doc.mbd!.paint!.faces).flatMap(([i, r]) => (by.has(r) ? [[Number(i), by.get(r)!]] : [])));
  }
  memo.set(doc, { c });
  return c;
}
/** barvy ploch pro 3D okno a STEP: podle tolerancí, je-li zapnuto (ze starší revize žádné – ne cizí); jinak ruční. Ruční barvy v dokumentu zůstávají. */
export const viewColors = (doc: CadDoc): Record<number, string> | undefined => (doc.mbd?.on ? (mbdColors(doc) ?? undefined) : doc.faceColors);

/** legenda s plochami (pořadí tabulky, jen řádky s plochou) */
export function legendOf(doc: CadDoc): LegendRow[] {
  const p = doc.mbd?.paint;
  if (!p || !paintFresh(doc)) return [];
  return tableOf(doc).rows.map((r) => ({ ...r, faces: Object.entries(p.faces).flatMap(([i, id]) => (id === r.id ? [Number(i)] : [])) })).filter((r) => r.faces.length);
}
