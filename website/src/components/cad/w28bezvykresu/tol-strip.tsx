"use client";
/**
 * Pruh nad listem (BD28-15): model má jiné tolerance než výkres, nebo je na výkresu změnil člověk. Nic se samo nepřepíše –
 * co se změní (stará → nová hodnota), ukáže okno a potvrdí člověk.
 */
import { useMemo } from "react";
import { sheetOptions } from "@/cad/drawing-agent";
import { sheetDimCheck } from "@/cad/drawing-dimcheck";
import type { DrawingResult } from "@/cad/drawing";
import { tr } from "@/cad/i18n";
import type { CadDoc, DrawingAnnotation, DrawingDoc } from "@/cad/types";
import { sheetBehind } from "@/cad/w28bezvykresu/sheet-state";
import { sheetTols } from "@/cad/w28provazani/sheet-tols";
import { openUpdate } from "../w28provazani/open";

/** hodnoty, které člověk změnil jen na výkresu a model je nemá */
function manual(doc: CadDoc, sheet: DrawingDoc, out: DrawingResult, anns: DrawingAnnotation[]) {
  return sheetTols(doc, { ...sheet, annotations: anns }, out, sheetDimCheck(doc, out, anns, sheetOptions(sheet))).diffs.filter((x) => x.dir !== "sheet");
}

export function TolStrip({ doc, sheet, out, anns, run }: { doc: CadDoc; sheet: DrawingDoc | undefined; out?: DrawingResult | null; anns?: DrawingAnnotation[]; run?: (cmd: string) => Promise<string> }) {
  const part = !!sheet && doc.kind !== "assembly" && doc.kind !== "draft";
  const behind = part && !!sheetBehind(doc, sheet);
  // výkres dílu bez tolerancí v modelu se modelem neřídí – nic se nenabízí
  const mine = useMemo(() => (part && !behind && out && anns && doc.functional?.length && sheet.basis?.tols ? manual(doc, sheet, out, anns) : []), [part, behind, out, anns, doc, sheet]);
  if (!behind && !mine.length) return null;
  const x = mine[0];
  return (
    <div role="alert" data-tol-strip={behind ? "model" : "sheet"} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 border-b border-amber-300 bg-amber-50 px-3 py-1.5 text-[12.5px] text-[#7a4b00]">
      <span className="min-w-0 flex-1 leading-snug">
        {behind ? tr("Tolerance v modelu se od tohoto výkresu liší. Výkres zůstává, jak je.") : tr("Na výkresu je jiný údaj než v modelu: {0} – výkres {1}, model {2}.", x.label, x.sheet || tr("není"), x.model || tr("není"))}
        {mine.length > 1 && ` ${tr("Další rozdíly: {0}.", mine.length - 1)}`}
      </span>
      {run && (
        <button type="button" data-tol-strip-update onClick={openUpdate} className="min-h-10 rounded-lg border border-amber-400 bg-white px-3 py-1 font-medium sm:min-h-8">
          {behind ? tr("Zobrazit a aktualizovat") : tr("Převzít do modelu…")}
        </button>
      )}
    </div>
  );
}
