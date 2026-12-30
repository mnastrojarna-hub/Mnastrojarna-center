"use client";
/** Legenda barev přímo ve 3D okně (BD28-19): co která barva znamená, bez papíru; klepnutí na řádek ukáže plochy v modelu. */
import { useMemo, useState } from "react";
import { tr } from "@/cad/i18n";
import type { CadDoc } from "@/cad/types";
import { legendOf } from "@/cad/w28bezvykresu/paint";
import { rowLabel } from "@/cad/w28bezvykresu/table";

export function LegendOverlay({ doc, onSelect }: { doc: CadDoc; onSelect: (faces: number[]) => void }) {
  const [open, setOpen] = useState(true);
  const rows = useMemo(() => legendOf(doc).filter((r) => r.faces.length), [doc]);
  if (!rows.length) return null;
  const general = [doc.mbd?.general?.tol, doc.mbd?.general?.ra].filter(Boolean).join(" · ");
  return (
    <section data-mbd-legend={rows.length} aria-label={tr("Legenda barev")} className="absolute left-2 top-2 z-[11] max-w-[min(260px,62vw)] rounded-lg border border-[#cfd6de] bg-white/95 text-[12px] leading-tight text-[#26303b] shadow">
      <button type="button" data-mbd-legend-toggle aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-10 w-full items-center gap-2 px-2 text-left font-medium sm:min-h-7">
        <span className="flex-1">{tr("Legenda barev")}</span>
        {!open && <span aria-hidden className="flex gap-0.5">{rows.map((r) => <i key={r.when} className="h-3 w-3 rounded-sm border border-black/20" style={{ background: r.color }} />)}</span>}
        <span aria-hidden>{open ? "▴" : "▾"}</span>
      </button>
      {open && (
        <ul className="max-h-[38vh] overflow-auto pb-1">
          {rows.map((r) => (
            <li key={r.when}>
              <button type="button" data-mbd-legend-row={r.when} onClick={() => onSelect(r.faces)} className="flex min-h-10 w-full items-center gap-2 px-2 text-left hover:bg-[#eef3f8] sm:min-h-6">
                <i aria-hidden className="h-3.5 w-3.5 shrink-0 rounded-sm border border-black/20" style={{ background: r.color }} />
                <span className="flex-1">{rowLabel(r)}{r.when === "general" && general ? ` ${general}` : ""}</span>
                <span className="tabular-nums text-[#5b6776]">{r.faces.length}×</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
