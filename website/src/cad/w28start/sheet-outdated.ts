/** Zastaralost listů výkresu proti modelu a událost „model se změnil“ – vyňato z drawing-recompute.ts (VE28-11: start bez výkresů). */
import { modelId, type ModelId } from "../doc-outputs";
import type { CadDoc, DrawingDoc } from "../types";
import { noteBug } from "../w28hlaseni/quiet";

/** list spočítaný z jiné revize modelu, než je nynější: odkud a kam (null = odpovídá modelu, nebo neznámo – starší dokument) */
export type Outdated = { from: string; to: string };
export function sheetOutdated(doc: Pick<CadDoc, "kind"> & Partial<CadDoc>, s: Pick<DrawingDoc, "basis"> | undefined, id?: ModelId): Outdated | null {
  if (doc.kind === "draft" || !s?.basis) return null;
  const now = id ?? modelId(doc as CadDoc);
  return s.basis.sig === now.sig ? null : { from: s.basis.rev, to: now.rev };
}

/** zastaralé listy dokumentu (index v `doc.drawings`) */
export function outdatedSheets(doc: CadDoc, id: ModelId = modelId(doc)): { idx: number; sheet: DrawingDoc; od: Outdated }[] {
  if (doc.kind === "draft") return [];
  return (doc.drawings ?? []).flatMap((sheet, idx) => {
    const od = sheetOutdated(doc, sheet, id);
    return od ? [{ idx, sheet, od }] : [];
  });
}

/** změna modelu otevřeného dokumentu: klíč dokumentu (záložka), revize před a po, otisk nynější geometrie */
export type ModelChange = { key?: string; from: string; to: string; sig: string };
const subs = new Set<(e: ModelChange) => void>();
/**
 * Událost „model se změnil“ – vydá ji aplikace při změně otisku geometrie dokumentu (cad-app). Živá relace (K13) se na ni
 * napojí a zneplatní výkres ostatním účastníkům; výkres sám pozná zastaralost z razítka přepočtu listu.
 */
export const modelChanges = {
  on(fn: (e: ModelChange) => void): () => void {
    subs.add(fn);
    return () => void subs.delete(fn);
  },
  emit(e: ModelChange): void {
    for (const f of [...subs]) {
      try {
        f(e);
      } catch (bug0) {
        noteBug(bug0, "drawing-recompute.emit");
        /* posluchač nesmí shodit aplikaci */
      }
    }
  },
};
