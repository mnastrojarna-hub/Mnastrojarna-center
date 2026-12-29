"use client";
/** Volba filtru výběru se zámkem „držet trvale“ (OK27-06): řada obrázků (okno Měření) nebo rozbalovací pole (stavový řádek). */
import { tr } from "@/cad/i18n";
import { cn } from "@/lib/cn";
import { CadIcon } from "../cad-icons";
import { FILTER_LABEL, type SelFilter } from "../selection";
import { fits } from "@/cad/w27okna/filter-state";
import type { PickFilterCtl } from "./use-pick-filter";

export const filtersOf = (isAsm: boolean) => (Object.keys(FILTER_LABEL) as SelFilter[]).filter((f) => fits(f, isAsm));

export function FilterLock({ pf, className }: { pf: PickFilterCtl; className?: string }) {
  const t = pf.locked ? tr("Filtr se drží trvale – kliknutím zámek zrušíte") : tr("Držet filtr trvale (jinak se po příkazu vrátí)");
  return (
    <button type="button" data-filter-lock aria-pressed={pf.locked} aria-label={t} title={t} onClick={() => pf.setLocked(!pf.locked)} className={cn("cad-zamek grid shrink-0 place-items-center rounded", className)}>
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <rect x="5" y="11" width="14" height="9" rx="2" fill={pf.locked ? "currentColor" : "none"} />
        <path d={pf.locked ? "M8 11V7.5a4 4 0 0 1 8 0V11" : "M8 11V7.5a4 4 0 0 1 7.6-1.7"} />
      </svg>
    </button>
  );
}

export function FilterRow({ pf, only }: { pf: PickFilterCtl; only: SelFilter[] }) {
  return (
    <div className="cad-volby" data-filter-row>
      {only.map((f) => (
        <button key={f} type="button" aria-pressed={pf.filter === f} onClick={() => pf.setFilter(f)} title={tr("Vybírat: {0}", tr(FILTER_LABEL[f]))} className="cad-volba">
          <CadIcon name={`flt-${f}`} className="h-8 w-8" />
          <span>{f === "body" ? tr("Těleso") : tr(FILTER_LABEL[f])}</span>
        </button>
      ))}
      <FilterLock pf={pf} className="w-8 self-stretch" />
    </div>
  );
}

export function FilterStatus({ pf, isAsm }: { pf: PickFilterCtl; isAsm: boolean }) {
  return (
    <span className="flex items-center gap-1">
      <label className="flex items-center gap-1.5 text-[11.5px] text-[#5b6776]" title={tr("Filtr výběru (co se vybírá kliknutím)")}>
        {tr("Filtr")}
        <select value={pf.filter} data-filter-lent={pf.lent ? "1" : undefined} onChange={(e) => pf.setFilter(e.target.value as SelFilter)} className="rounded border border-[#c9d1da] bg-white px-1 py-0 text-[11.5px] text-[#1f2933]">
          {filtersOf(isAsm).map((f) => (
            <option key={f} value={f}>
              {tr(FILTER_LABEL[f])}
            </option>
          ))}
        </select>
      </label>
      <FilterLock pf={pf} className="h-6 w-6 max-sm:h-11 max-sm:w-9" />
    </span>
  );
}
