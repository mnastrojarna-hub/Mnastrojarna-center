"use client";
/** Kolik čeho je (DD27-11): díry podle průměru, bloky a ostatní prvky; na telefonu dole vedle tlačítek pohledu. */
import { tr } from "@/cad/i18n";
import { CadIcon } from "../../cad-icons";

export function CountCard({ title, rows, onClose }: { title: string; rows: { label: string; n: number }[]; onClose: () => void }) {
  return (
    <div role="status" data-count-card className="absolute left-3 top-[60px] z-[16] flex max-h-[60%] w-[260px] flex-col rounded-xl border border-[#d3cfd0] bg-white text-[#272425] shadow-2xl max-sm:bottom-3 max-sm:left-2 max-sm:right-[64px] max-sm:top-auto max-sm:w-auto">
      <div className="flex min-h-[44px] items-center gap-2 border-b border-[#e7e4e5] pl-3 pr-1">
        <CadIcon name="count2d" className="h-6 w-6" />
        <p className="flex-1 text-[14px] font-bold">{title}</p>
        <button type="button" onClick={onClose} aria-label={tr("Zavřít")} className="grid h-10 w-10 place-items-center rounded-lg text-[#5a5859] hover:bg-[#eeecec]">
          <CadIcon name="x" className="h-4 w-4" />
        </button>
      </div>
      <dl className="min-h-0 overflow-auto px-3 py-2 text-[14px]">
        {rows.map((r) => (
          <div key={r.label} className="flex items-baseline justify-between gap-3 border-b border-[#f0eeee] py-1 last:border-0">
            <dt>{r.label}</dt>
            <dd className="text-[17px] font-bold tabular-nums">{r.n}×</dd>
          </div>
        ))}
        {!rows.length && <p className="py-1 text-[#5a5859]">{tr("Nic tu není.")}</p>}
      </dl>
    </div>
  );
}
