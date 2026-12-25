/** Vlna 26 (V26-09): hodnocení listu – list se vykreslí do PDF, PDF se přečte zpět a boduje se to, co je v něm nakreslené. */
import type { DrawingCompute, DrawingExtras } from "../drawing-agent";
import type { CadDoc } from "../types";
import { sheetOverlaps } from "../drawing-overlaps";
import { isMissing } from "../dim-complete";
import { scorePage, type Score } from "./score";

export async function scoreSheet(doc: CadDoc, idx: number, compute: DrawingCompute, extras?: DrawingExtras): Promise<Score> {
  const { renderSheet, drawingFile } = await import("../drawing-export");
  const { readPdfPages } = await import("../drawing-readback");
  const { compareSheet } = await import("../drawing-outcheck");
  const { sheetDimCheck } = await import("../drawing-dimcheck");
  const { sheetOptions } = await import("../drawing-agent");
  const r = await renderSheet(doc, idx, compute, extras);
  const f = await drawingFile(r.out, "pdf", { base: "list", title: r.name });
  const page = (await readPdfPages(f.data))[0];
  const cmp = compareSheet(r.name, r.out, page, "pdf");
  const s = doc.drawings?.[idx];
  const dc = doc.kind === "assembly" || !s ? null : sheetDimCheck(doc, r.out, s.annotations, sheetOptions(s));
  return scorePage(page, { overlaps: sheetOverlaps(r.out).total, missing: dc?.items.filter(isMissing).length ?? 0, assembly: doc.kind === "assembly", /* soubor musí odpovídat listu (R19) */ mismatch: [...cmp.missing, ...cmp.clipped] });
}
