"use client";
/** Vlna 26, stopa M1 (M26-06, bod 2): tlačítko Stupně volnosti u seznamu vazeb = textový příkaz „sestava volnosti“. */
import { useState } from "react";
import { tr } from "@/cad/i18n";
import type { CadDoc } from "@/cad/types";
import { freedomRows } from "@/cad/w28klikani/freedom-groups";
import type { Freedom } from "@/cad/w26m1/volnosti";
import { cn } from "@/lib/cn";
import { CadIcon } from "./cad-icons";
import { reportGuiError } from "./gui-error-report";

export function AsmFreedom({ doc, run, onSelect }: { doc: CadDoc; run: () => Promise<{ freedom: Freedom; lines: string[] }>; onSelect: (id: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ doc: CadDoc; freedom?: Freedom; lines: string[]; error?: string } | null>(null);
  // výsledek platí jen pro stav sestavy, ze kterého se spočítal
  const now = res && res.doc.components === doc.components && res.doc.mates === doc.mates ? res : null;
  const go = async () => {
    setBusy(true);
    try {
      setRes({ doc, ...(await run()) });
    } catch (e) {
      reportGuiError("model.freedom", e);
      setRes({ doc, lines: [], error: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  const free = now?.freedom?.comps.filter((c) => c.dof > 0) ?? [];
  return (
    <div className="ml-3 mr-2 mt-1 text-[11px]" data-asm-freedom={now?.freedom ? now.freedom.dof : ""}>
      <button type="button" data-asm-freedom-run disabled={busy} onClick={() => void go()} title={tr("Spočítá, kolik a jakých pohybů vazby každé komponentě ještě dovolí (posuv nebo natočení po osách). Sestavu nemění.")} className="flex items-center gap-1.5 rounded border border-[#cfd6de] bg-white px-2 py-1 font-semibold text-[#4a5664] hover:bg-[#f3f6f9] disabled:opacity-50">
        <CadIcon name="move" className="h-3.5 w-3.5" />
        {busy ? tr("Počítám…") : tr("Stupně volnosti")}
      </button>
      {now?.error && <p className="mt-1 text-[#b42318]">{now.error}</p>}
      {now?.freedom && (
        <div className="mt-1 leading-snug text-[#4a5664]">
          <p className={cn("font-semibold", now.freedom.dof === 0 && "text-emerald-700")}>{now.lines[0]}</p>
          <ul>
            {freedomRows(free, now.lines.slice(1, 1 + free.length)).map((r) => (
              <li key={r.id}>
                <button type="button" data-asm-freedom-comp={r.name} onClick={() => onSelect(r.id)} title={tr("Vybrat komponentu v sestavě")} className="text-left hover:text-brand">
                  {r.count > 1 ? `${r.count}× ` : ""}„{r.name}“: {r.text}
                </button>
              </li>
            ))}
          </ul>
          {now.lines.slice(1 + free.length).map((l) => (
            <p key={l} className="text-[#7a5600]">{l}</p>
          ))}
        </div>
      )}
    </div>
  );
}
