/**
 * Soubor výkresu bez otevřeného výkresového prostředí (R26-02, R26-03): tytéž listy a tatáž brána jako tlačítka PDF / DXF /
 * DWG ve výkresu – cesta člověka (`agent: false`, bez razítka „PRACOVNÍ“). Nevydané listy se nejdřív přepočítají z nynějšího
 * modelu; kóty, kterým zmizela geometrie, se vrátí ve `lost` a soubor se kvůli nim sám nepřepíše.
 */
import type { CadDoc, DrawingDoc } from "@/cad/types";
import type { DrawingExportFormat, SheetOut } from "@/cad/drawing-export";
import type { DrawingCompute, DrawingExtras } from "@/cad/drawing-agent";
import { modelId } from "@/cad/doc-outputs";
import { sheetsSig } from "@/cad/w26rodina/sheet-sig";
import { cad } from "@/cad/client";
import { noteBug } from "@/cad/w28hlaseni/quiet";

export type DrawingFile = {
  name: string;
  mime: string;
  data: Uint8Array;
  sheets: string[];
  sheetSig: string;
  rev?: string;
  /** dokument s přepočítanými listy (vstup, když se nic nezměnilo) */
  drawings?: DrawingDoc[];
  /** kóty bez opory v modelu */
  lost: string[];
  /** soubor neodpovídá listu (zpětné čtení) – nesmí nahradit dobrý soubor */
  mismatch?: string;
  /** otevřené body listu */
  open: string[];
};

const dwgVersion = () => {
  try {
    return (localStorage.getItem("mn-cad-dwg-version") ?? undefined) as import("@/cad/formats/dwg-versions").DwgVersion | undefined;
  } catch (bug0) {
    noteBug(bug0, "drawing-file.dwgVersion");
    return undefined;
  }
};

export async function makeDrawingFile(doc0: CadDoc, format: DrawingExportFormat, ids: readonly string[], extras: DrawingExtras): Promise<DrawingFile> {
  const X = await import("@/cad/drawing-export");
  const R = await import("@/cad/drawing-recompute");
  const { drawingKey } = await import("@/cad/drawing-sets");
  const { docOpenPoints } = await import("@/cad/drawing-openpoints");
  const { gateOutput } = await import("@/cad/drawing-outgate");
  const { exportOriginFor } = await import("@/cad/engine/provenance-replay");
  const compute: DrawingCompute = (d, m, o) => cad.drawing(d, m, o);
  let doc = doc0;
  const id = modelId(doc);
  const list: SheetOut[] = [];
  const lost: string[] = [];
  const idx = ids.map((x) => (doc.drawings ?? []).findIndex((s) => s.id === x)).filter((i) => i >= 0);
  for (const i of idx) {
    let s = await X.renderSheet(doc, i, compute, extras);
    const sheet = doc.drawings![i];
    if (!sheet.issued) {
      const rc = R.recomputeSheet(sheet, s.out.views, id, doc);
      lost.push(...rc.orphans.map((o) => R.orphanLabel(o)));
      if (rc.changed && R.sheetOutdated(doc, sheet, id)) {
        doc = { ...doc, drawings: doc.drawings!.map((x, k) => (k === i ? rc.sheet : x)) };
        if (rc.settled.length) s = await X.renderSheet(doc, i, compute, extras);
      }
    }
    list.push(s);
  }
  const meta = list[0].meta;
  const base = X.drawingBase(meta.name || doc.name, doc, drawingKey(doc.drawings![idx[0]]));
  const fo = { base, title: meta.name, dwgVersion: dwgVersion(), bom: meta.bom, modelRev: id.rev, rev: meta.revision || undefined };
  const extra = [...X.generalTolWarnings(doc, list), ...(await docOpenPoints(doc, { extras }, { clearance: (req) => cad.clearance(req), sheets: ids }))];
  const origin = exportOriginFor(doc);
  const { file, gate } = await gateOutput(list, format, (ss) => X.drawingFileSheets(ss as SheetOut[], format, fo), { agent: false, extra, ...(meta.bom ? { bomRows: meta.bom.length } : {}), ...(origin ? { origin } : {}) });
  return {
    name: file.name,
    mime: file.mime,
    data: file.data,
    sheets: [...ids],
    sheetSig: sheetsSig(doc, ids),
    ...(meta.revision ? { rev: meta.revision } : {}),
    ...(doc !== doc0 ? { drawings: doc.drawings } : {}),
    lost,
    ...(gate.check.state === "mismatch" ? { mismatch: gate.check.errors.slice(0, 2).join("; ") } : {}),
    open: gate.state.open,
  };
}

/** kóty nevydaných listů, kterým v nynějším modelu zmizela geometrie (popisy) – výkres přitom nemusí být otevřený */
export async function lostDims(doc: CadDoc, extras: DrawingExtras): Promise<string[]> {
  const X = await import("@/cad/drawing-export");
  const R = await import("@/cad/drawing-recompute");
  const compute: DrawingCompute = (d, m, o) => cad.drawing(d, m, o);
  const id = modelId(doc);
  const out: string[] = [];
  for (const [i, sheet] of (doc.drawings ?? []).entries()) {
    if (sheet.issued || !sheet.annotations?.length) continue;
    const s = await X.renderSheet(doc, i, compute, extras);
    out.push(...R.recomputeSheet(sheet, s.out.views, id, doc).orphans.map((o) => R.orphanLabel(o)));
  }
  return out;
}
