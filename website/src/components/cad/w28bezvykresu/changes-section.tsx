"use client";
/** Změny od předání v okně Bez výkresu (BD28-12): které plochy mají jinou toleranci než model, který má dílna. */
import { useMemo } from "react";
import type { FaceLite } from "@/cad/agent";
import { tr } from "@/cad/i18n";
import type { CadDoc } from "@/cad/types";
import { lookOn } from "@/cad/w28bezvykresu/measured";
import { CHANGE_COLOR, changeLine, changesOf } from "@/cad/w28bezvykresu/rev";

export function ChangesSection({ doc, faces, sel, busy, exec, onSelect }: { doc: CadDoc; faces: readonly FaceLite[]; sel: readonly number[]; busy: boolean; exec: (cmd: string, good?: string) => Promise<boolean>; onSelect: (faces: number[]) => void }) {
  const diff = useMemo(() => changesOf(doc, faces), [doc, faces]);
  if (!diff || (!diff.list.length && !diff.shape)) return null;
  const on = lookOn(doc, "rev");
  return (
    <details data-mbd-changes open className="rounded border border-[#e3e8ee]">
      <summary className="flex min-h-10 cursor-pointer items-center px-2 font-medium sm:min-h-8">{tr("Změny od předání ({0})", diff.list.length)}</summary>
      <div className="space-y-2 p-2">
        <p className="leading-snug text-[#5b6776]">{diff.shape ? tr("Dílna má starší tvar i údaje. Pošlete jí nový balíček.") : tr("Dílna má starší údaje. Pošlete jí nový balíček.")}</p>
        {diff.list.some((c) => c.faces.length) && (
          <button type="button" data-mbd-changes-show aria-pressed={on} disabled={busy} onClick={() => void exec(on ? "bez výkresu změny barvy vyp" : "bez výkresu změny barvy", on ? undefined : tr("Barvy ve 3D ukazují změny od předání."))} className="min-h-10 rounded-lg border border-[#cfd6de] bg-white px-2.5 py-1.5 text-[13px] leading-tight text-[#26303b] hover:bg-[#eef3f8] disabled:opacity-40 aria-pressed:border-brand aria-pressed:bg-[#fdf0ef] sm:min-h-8 sm:px-2 sm:py-1 sm:text-[12.5px]">{tr("Změny barvou ve 3D")}</button>
        )}
        <ul className="space-y-1">
          {diff.list.map((c, i) => (
            <li key={i}>
              <button type="button" data-mbd-change={c.kind} disabled={!c.faces.length} onClick={() => onSelect(c.faces)} style={{ borderLeftColor: CHANGE_COLOR[c.kind] }} className={`block min-h-10 w-full rounded border-l-4 px-2 py-1 text-left leading-snug sm:min-h-8 ${c.faces.some((f) => sel.includes(f)) ? "bg-[#fdf0ef]" : "bg-[#f5f7fa] enabled:hover:bg-[#eef3f8]"}`}>{changeLine(c)}</button>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
