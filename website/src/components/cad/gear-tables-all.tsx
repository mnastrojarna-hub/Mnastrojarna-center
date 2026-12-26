"use client";
/**
 * U7 (vlna 24, kolo 4, stopa ux2): na list výkresu se vejdou tabulky ozubení prvních kol (GEAR_TABLES_MAX); hláška listu
 * odkazuje v okně aplikace na toto tlačítko (gui-advice.ts) – vypíše tabulky všech kol dílu (totéž jako text `kolo tabulka vše`).
 */
import { useState } from "react";
import { gearTableReport } from "@/cad/agent-gears-table";
import { tr } from "@/cad/i18n";
import type { CadDoc } from "@/cad/types";

export function GearTablesAll({ doc, n }: { doc: CadDoc; n: number }) {
  const [open, setOpen] = useState(false);
  let text = "";
  if (open) {
    try {
      text = gearTableReport(doc, "*").join("\n");
    } catch (e) {
      text = (e as Error).message;
    }
  }
  return (
    <div className="mt-1">
      <button type="button" data-gear-tables-all-btn aria-expanded={open} onClick={() => setOpen((o) => !o)} className="rounded border border-[#2563eb] bg-[#eff5ff] px-2 py-1 text-[11.5px] font-medium text-[#1d4ed8] hover:bg-[#dbe8ff]">
        {open ? tr("Skrýt tabulky všech kol") : tr("Tabulky všech kol ({0})", n)}
      </button>
      {open && (
        <pre data-gear-tables-all className="mt-1 max-h-72 overflow-auto whitespace-pre-wrap rounded border border-ink-700/10 bg-white p-2 font-mono text-[10.5px] leading-snug">
          {text}
        </pre>
      )}
    </div>
  );
}
