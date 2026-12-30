"use client";
/** Pruh nad listem (BD28-15): model má jiné tolerance než výkres – list se sám nepřepíše, aktualizaci spustí člověk. */
import { useState } from "react";
import { tr } from "@/cad/i18n";
import type { CadDoc, DrawingDoc } from "@/cad/types";
import { sheetBehind } from "@/cad/w28bezvykresu/sheet-state";
import { reportGuiError } from "../gui-error-report";

/** nejdelší stálý úsek hlášky o děrách s různou tolerancí (sheet.ts) – podle něj se v protokolu pozná důvod */
const part = () => tr("! kóta „{0}“ popisuje díry s různou tolerancí v modelu ({1}) – sjednoťte údaj, nebo díry okótujte zvlášť").split(/\{\d\}/).sort((a, b) => b.length - a.length)[0];

export function TolStrip({ doc, sheet, run }: { doc: CadDoc; sheet: DrawingDoc | undefined; run?: (cmd: string) => Promise<string> }) {
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState("");
  if (!sheet || doc.kind === "assembly" || doc.kind === "draft" || !sheetBehind(doc, sheet)) return null;
  const go = async () => {
    if (!run) return;
    setBusy(true);
    try {
      const l = (await run("výkres aktualizovat tolerance")).split("\n").map((x) => x.trim()).find((x) => /^[✗⚠]/.test(x) && x.includes(part()));
      setWhy(l?.replace(/^[✗⚠]\s*(?:[^\s:]+ \d+:\s*)?/, "") ?? "");
    } catch (e) {
      reportGuiError("model.mbd", e);
      setWhy(tr("Aktualizace se nepovedla. Zkuste to znovu."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div role="alert" data-tol-strip className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 border-b border-amber-300 bg-amber-50 px-3 py-1.5 text-[12.5px] text-[#7a4b00]">
      <span className="min-w-0 flex-1 leading-snug">{tr("Tolerance v modelu se od tohoto výkresu liší. Výkres zůstává, jak je.")}{why && <span className="block font-medium">{why}</span>}</span>
      {run && <button type="button" data-tol-strip-update disabled={busy} onClick={() => void go()} className="min-h-10 rounded-lg border border-amber-400 bg-white px-3 py-1 font-medium disabled:opacity-40 sm:min-h-8">{busy ? tr("Počítám…") : tr("Aktualizovat tolerance na výkresu")}</button>}
    </div>
  );
}
