/** Vlna 26 (V26-09): hodnocení listu – list se vykreslí do PDF, PDF se přečte zpět a boduje se to, co je v něm nakreslené. */
import type { DrawingCompute, DrawingExtras } from "../drawing-agent";
import type { CadDoc } from "../types";
import { overlapsAll, tightAtFrame } from "./frame-gap";
import { isMissing } from "../dim-complete";
import { VIEW_LABEL, type PlacedView, type ViewKey } from "../drawing";
import { tr } from "../i18n";
import { missedHoles } from "./step-cut";
import { threadByName } from "../defaults";
import { treatmentGaps } from "./treatment";
import { scorePage, type Score } from "./score";

/** V26-04: základní pohledy leží v průmětu – horní / spodní pod hlavním (stejné x), levý / pravý vedle něj (stejné y) */
export function askewViews(views: readonly PlacedView[]): string[] {
  const f = views.find((v) => v.key === "front");
  if (!f) return [];
  const off = (v: PlacedView, k: 0 | 1) => (k === 0 ? v.px - v.x0 * v.s : v.py - v.y0 * v.s);
  return views.filter((v) => v.s === f.s && ((["top", "bottom"].includes(v.key) && Math.abs(off(v, 0) - off(f, 0)) > 0.05) || (["left", "right", "back"].includes(v.key) && Math.abs(off(v, 1) - off(f, 1)) > 0.05))).map((v) => tr(VIEW_LABEL[v.key as ViewKey] ?? v.key));
}

/** závitové díry se dnem, u kterých závit nemá místo na výběh (méně než 2 stoupání do dna) */
export function deepTaps(doc: CadDoc): { name: string; depth: number; len: number }[] {
  return doc.features.flatMap((h) => {
    if (h.type !== "hole" || h.suppressed || h.kind !== "tapped" || !(h.depth > 0) || (h.end && h.end.kind !== "blind")) return [];
    const t = threadByName(h.thread);
    if (!t || h.depth - (h.threadDepth || h.depth) >= 2 * t.pitch - 1e-6) return [];
    return [{ name: h.name, depth: h.depth, len: Math.max(1, Math.floor(h.depth - 2.5 * t.pitch)) }];
  });
}

export async function scoreSheet(doc: CadDoc, idx: number, compute: DrawingCompute, extras?: DrawingExtras, brief?: readonly string[]): Promise<Score> {
  const { renderSheet, drawingFile } = await import("../drawing-export");
  const { readPdfPages } = await import("../drawing-readback");
  const { compareSheet } = await import("../drawing-outcheck");
  const { sheetDimCheck } = await import("../drawing-dimcheck");
  const { sheetOptions } = await import("../drawing-agent");
  const r = await renderSheet(doc, idx, compute, extras);
  const f = await drawingFile(r.out, "pdf", { base: "list", title: r.name });
  const page = (await readPdfPages(f.data))[0];
  // znaky, které písmo PDF nemá (⌴, ↧ v tabulce děr), kreslí zapisovač čarami – porovnává se stejně jako při ověření výstupu
  const { pdfCoverage } = await import("../pdf");
  const { fontSafe } = await import("../drawing-symbols");
  const cmp = compareSheet(r.name, { ...r.out, ...fontSafe({ polys: r.out.polys, texts: r.out.texts }, await pdfCoverage()) }, page, "pdf");
  const s = doc.drawings?.[idx];
  const dc = doc.kind === "assembly" || !s ? null : sheetDimCheck(doc, r.out, s.annotations, sheetOptions(s));
  return scorePage(page, { ...(r.out.titleBlock?.own ? { title: r.out.titleBlock } : {}), ...(brief?.length ? { treat: treatmentGaps(brief, doc) } : {}), askew: askewViews(r.out.views), overlaps: overlapsAll(r.out), atFrame: tightAtFrame(r.out).length, missing: dc?.items.filter(isMissing).length ?? 0, assembly: doc.kind === "assembly", ...(r.out.hatchDirs ? { hatchDirs: r.out.hatchDirs } : {}), wide: r.out.views.find((v) => v.key === "front")?.w, broken: r.out.views.some((v) => v.brk?.length), norm: { whole: r.out.whole, threads: r.out.threads, deepTaps: deepTaps(doc), ...(r.out.balloons ? { balloonViews: Object.fromEntries(r.out.balloons.map((b) => [b.pos, b.view ?? ""])) } : {}), ...((m) => (m ? { missed: { what: m.what, cmd: "výkres auto lomený řez" } } : {}))(s ? missedHoles(r.out, sheetOptions(s)) : null) }, /* soubor musí odpovídat listu (R19) */ mismatch: [...cmp.missing, ...cmp.clipped] });
}
