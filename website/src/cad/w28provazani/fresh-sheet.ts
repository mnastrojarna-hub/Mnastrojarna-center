/** Přepočet jednoho listu z nynějšího modelu a co se na něm změní – společné pro `přepočítat vše` i nabídku aktualizace. */
import type { DrawingCompute, DrawingExtras } from "../drawing-agent";
import { renderSheet, type SheetOut } from "../drawing-export";
import { recomputeSheet } from "../drawing-recompute";
import type { ModelId } from "../doc-outputs";
import type { CadDoc, SheetChange } from "../types";
import { addChanges, diffAnns } from "../w27vykres/changes";

export async function freshSheet(d: CadDoc, i: number, compute: DrawingCompute, extras: DrawingExtras | undefined, id: ModelId): Promise<{ doc: CadDoc; out: SheetOut; changed: SheetChange[]; touched: boolean }> {
  let out = await renderSheet(d, i, compute, extras);
  const rc = recomputeSheet(d.drawings![i], out.out.views, id, d);
  if (!rc.changed) return { doc: d, out, changed: [], touched: false };
  // VM27-08 / MG27-17: co na listu změnila změna modelu (kóty i pohledy) zůstane označené, dokud to člověk nevezme na vědomí
  const changed = rc.outdated ? [...rc.views, ...diffAnns(out.out.views, d.drawings![i].annotations, out.anns)] : [];
  const changes = addChanges(rc.sheet.changes, changed);
  const doc = { ...d, drawings: d.drawings!.map((x, k) => (k === i ? { ...rc.sheet, changes } : x)) };
  if (!changes) delete doc.drawings[i].changes;
  if (rc.settled.length) out = await renderSheet(doc, i, compute, extras);
  return { doc, out, changed, touched: true };
}
