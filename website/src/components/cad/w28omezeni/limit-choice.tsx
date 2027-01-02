"use client";
/** „Co smí příjemce“ v dialogu Sdílet (SO28): výchozí vše; jen prohlížení, nebo práva po jednom. */
import { tr } from "@/cad/i18n";
import { allRights, RIGHTS, rightLabel, type Right } from "@/cad/w28omezeni/rights";
import { cn } from "@/lib/cn";
import { Check } from "../w28projekt/picker";

const pill = (on: boolean) => cn("rounded-full border px-2.5 py-1 text-[12px] max-sm:min-h-[40px]", on ? "border-brand bg-brand text-white" : "border-[#cfd6de] bg-white hover:border-brand/50");

export function LimitChoice({ rights, onChange }: { rights: readonly Right[]; onChange: (r: Right[]) => void }) {
  const all = allRights(rights);
  return (
    <div className="flex flex-col gap-1.5" data-share-rights={all ? "all" : rights.join(",") || "view"}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{tr("Co smí příjemce:")}</span>
        <button type="button" aria-pressed={all} data-rights-all onClick={() => onChange([...RIGHTS])} className={pill(all)}>
          {tr("vše")}
        </button>
        <button type="button" aria-pressed={!all} data-rights-view onClick={() => onChange([])} className={pill(!all)}>
          {tr("jen prohlížet")}
        </button>
      </div>
      {!all && (
        <>
          <RightChecks rights={rights} list={RIGHTS} onChange={onChange} />
          <p className="text-[11.5px] leading-relaxed text-[#6b7785]">
            {tr("Model si otočí, změří a na zkoušku v něm může mazat nebo kreslit, ale neodnese ho.")} {rights.includes("edit") ? "" : tr("Postup tvorby v odkazu není.")} {tr("Práva můžete změnit i po odeslání, snímku obrazovky ale zabránit nejde.")}
          </p>
        </>
      )}
    </div>
  );
}

export function RightChecks({ rights, list, onChange, disabled }: { rights: readonly Right[]; list: readonly Right[]; onChange: (r: Right[]) => void; disabled?: boolean }) {
  return (
    <div className={cn("flex flex-wrap gap-x-4 gap-y-1.5", disabled && "pointer-events-none opacity-60")}>
      {list.map((r) => (
        <label key={r} className="flex cursor-pointer items-center gap-2 max-sm:min-h-[40px]">
          <Check mark={r} label={rightLabel(r)} on={rights.includes(r)} onChange={(on) => onChange(on ? [...rights, r] : rights.filter((x) => x !== r))} />
          {rightLabel(r)}
        </label>
      ))}
    </div>
  );
}
