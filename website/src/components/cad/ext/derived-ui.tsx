/**
 * GUI-B09 (vlna 24, kolo 4): formulář prvku Odvozený díl ze sestavy – zdroj, počet komponent, stav vazby na sestavu
 * (✓ odpovídá / ⚠ změnila se / ℹ není otevřená), volba sloučit × oddělené a tlačítko „Obnovit ze sestavy“.
 * Sestavy záložek dodá aplikace (`setDerivedAsmLookup` v cad-app.tsx) – formulář nemá přístup k pracovnímu prostoru.
 */
import { tr } from "@/cad/i18n";
import { derivedOf, derivedStates, derivedStateText, refreshDerived, type DerivedJoin } from "@/cad/derived-part";
import type { CadDoc } from "@/cad/types";
import { cn } from "@/lib/cn";
import { registerIcon } from "./icons";
import { registerExtUi, type ExtFormProps } from "./registry";

registerIcon("asm-derived", <><rect x="3" y="14" width="18" height="6" rx="1" /><rect x="10" y="4" width="4" height="10" rx="0.5" /><path d="M8 14l2-2M16 14l-2-2" /></>);

let lookup: (name: string) => CadDoc | null = () => null;
/** aplikace: sestava otevřená v záložce podle názvu (pro stav a obnovu odvozeného dílu) */
export function setDerivedAsmLookup(fn: (name: string) => CadDoc | null): void {
  lookup = fn;
}

function DerivedForm({ f, doc, onChange }: ExtFormProps) {
  const d = derivedOf(f);
  const st = derivedStates({ ...doc, features: [f] }, lookup)[0];
  const join: DerivedJoin = d.join === "keep" ? "keep" : "fuse";
  const tone = st.state === "stale" ? "border-[#f0c36d] bg-[#fff8e6] text-[#7a5200]" : st.state === "missing" ? "border-[#d5dbe2] bg-[#f6f8fa] text-[#5b6776]" : "border-[#b7e0c2] bg-[#effaf2] text-[#1f6b35]";
  return (
    <div className="space-y-3" data-derived-form>
      <p className="text-[12.5px]">
        {tr("Zdrojová sestava")}: <b>{d.source}</b> · {tr("{0} komponent", d.count)}
      </p>
      <p data-derived-state={st.state} className={cn("rounded border px-2 py-1.5 text-[12px] leading-snug", tone)}>
        {derivedStateText(st, true)}
      </p>
      <button
        type="button"
        data-derived-refresh
        disabled={st.state !== "stale"}
        onClick={() => {
          const r = refreshDerived({ ...doc, features: [f] }, lookup);
          const g = r.doc.features[0];
          if (r.refreshed.length && g.type === "ext") onChange(g.data);
        }}
        className="w-full rounded bg-[#2563eb] py-2 text-[12.5px] font-semibold text-white hover:bg-[#1d4ed8] disabled:bg-[#cfd6de] disabled:text-[#5b6776]"
      >
        {tr("Obnovit ze sestavy")}
      </button>
      <div>
        <p className="mb-1 text-[11px] font-medium uppercase tracking-wider text-ink-700/55">{tr("Tělesa")}</p>
        <div className="grid grid-cols-2 gap-1 rounded-md bg-[#eef2f6] p-0.5">
          {(
            [
              ["fuse", tr("Sloučit (svařenec)")],
              ["keep", tr("Oddělené objemy")],
            ] as [DerivedJoin, string][]
          ).map(([v, l]) => (
            <button key={v} type="button" data-derived-join={v} aria-pressed={join === v} onClick={() => onChange({ join: v })} className={cn("rounded py-1.5 text-[12px]", join === v ? "bg-white font-medium shadow-sm" : "text-[#5b6776]")}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <p className="text-[10.5px] leading-snug text-[#8a95a3]">{tr("Díly sestavy na svých místech jako jeden díl. Po změně dílu převezměte díl do sestavy (Kusovník › Obnovit z dílů) a potom zde Obnovit ze sestavy.")}</p>
    </div>
  );
}

registerExtUi("asm.derived", { Form: DerivedForm });
