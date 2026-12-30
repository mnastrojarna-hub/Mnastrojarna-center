"use client";
/** KT28-15: pod vazbou Ozubení ve stromu sestavy – druh soukolí, skutečný smysl otáčení obou kol, varování s opravou a šipky ve 3D. */
import { useEffect, useRef, useState } from "react";
import { tr } from "@/cad/i18n";
import type { CadDoc, Mate } from "@/cad/types";
import type { GearSense, Wheels } from "@/cad/w28pohyb/gear-sense";
import { quiet } from "@/cad/w28hlaseni/quiet";
import { cn } from "@/lib/cn";
import { CadIcon } from "../cad-icons";
import { ChainRow } from "./chain-row";
import { gearArrows, useGearArrows } from "./gear-arrows";

type Mod = typeof import("@/cad/w28pohyb/gear-sense");
export type LoadGears = () => Promise<{ m: Mod; list: GearSense[] }>;
const WORD: Record<Wheels, string> = { external: "vnější", internal: "vnitřní", chain: "řetěz", belt: "řemen", other: "jiný" };
const WHEELS: Wheels[] = ["external", "internal", "chain", "belt", "other"];

export function GearSenseRow({ m, doc, load, onRun }: { m: Mate; doc: CadDoc; load: LoadGears; onRun?: (text: string) => void }) {
  const [res, setRes] = useState<{ m: Mod; s: GearSense | undefined; doc: CadDoc } | null>(null);
  const shown = useGearArrows()?.mate === m.id;
  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => {
    let dead = false;
    const t = setTimeout(() => {
      loadRef.current().then(
        (r) => !dead && setRes({ m: r.m, s: r.list.find((x) => x.mate === m.id), doc }),
        (e) => void quiet(e, "gear-sense-row.load", null),
      );
    }, 250);
    return () => {
      dead = true;
      clearTimeout(t);
    };
    // smysl závisí na polohách, vazbách a dílech – to vše je v `components` a `mates`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.components, doc.mates, m.id]);
  const s = res?.s;
  const fresh = res?.doc.components === doc.components && res?.doc.mates === doc.mates;
  // zapnuté šipky drží krok se sestavou; po smazání vazby zmizí
  useEffect(() => {
    if (shown && res && s) gearArrows.set({ mate: m.id, ...res.m.senseGfx([s]) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [res]);
  useEffect(() => () => void (gearArrows.get()?.mate === m.id && gearArrows.set(null)), [m.id]);
  const no = (doc.mates ?? []).findIndex((x) => x.id === m.id) + 1;
  const wrong = s?.ok === false;
  return (
    <div className="ml-4 mt-0.5 text-[11px] leading-snug" onClick={(e) => e.stopPropagation()} data-gear-sense={s ? (wrong ? "wrong" : s.ok ? "ok" : "unchecked") : ""}>
      <label className="flex items-center gap-1.5" title={tr("Podle druhu soukolí program hlídá smysl otáčení: vnější ozubení proti sobě, vnitřní, řetěz a řemen souhlasně. Volba smysl zároveň nastaví podle skutečného směru os.")}>
        <span className="shrink-0 text-[#6b7785]">{tr("Druh soukolí")}</span>
        <select data-gear-wheels={m.id} value={m.wheels ?? ""} onChange={(e) => e.target.value && onRun?.(`sestava vazba ${no} druh ${WORD[e.target.value as Wheels]}`)} className="min-w-0 flex-1 rounded border border-[#cfd6de] bg-white px-1 py-0.5">
          <option value="">{s?.from === "wheels" ? tr("podle kol") : tr("nezadáno")}</option>
          {WHEELS.map((w) => (
            <option key={w} value={w}>
              {tr({ external: "Vnější ozubení", internal: "Vnitřní ozubení", chain: "Řetěz", belt: "Řemen", other: "Přes další kola (smysl nekontrolovat)" }[w])}
            </option>
          ))}
        </select>
      </label>
      {s && (
        <p data-gear-sense-text className={cn("mt-0.5", !fresh && "opacity-50", wrong ? "text-[#912018]" : "text-[#4a5664]")}>
          {wrong ? `⚠ ${res.m.senseProblem(s)}` : res.m.senseText(s)}
        </p>
      )}
      {s && (
        <span className="mt-1 flex flex-wrap gap-1.5">
          <button type="button" data-gear-arrows={m.id} aria-pressed={shown} onClick={() => gearArrows.set(shown ? null : { mate: m.id, ...res.m.senseGfx([s]) })} title={tr("Ukáže v modelu, kterým směrem se která kola točí.")} className={cn("flex items-center gap-1 rounded border px-1.5 py-[1px]", shown ? "border-brand bg-brand/10" : "border-[#cfd6de] bg-white hover:bg-[#f3f6f9]")}>
            <CadIcon name="rotate" className="h-3 w-3" />
            {tr("Šipky otáčení")}
          </button>
          {wrong && onRun && (
            <button type="button" data-gear-fix={m.id} onClick={() => onRun(res.m.senseFix(s))} className="rounded border border-[#f3c4c0] bg-white px-1.5 py-[1px] font-semibold text-[#b42318] hover:bg-[#fde8e7]">
              {tr("Opravit smysl")}
            </button>
          )}
        </span>
      )}
      {s && onRun && (s.kind === "chain" || s.kind === "belt") && <ChainRow m={m} doc={doc} belt={s.kind === "belt"} onRun={onRun} />}
    </div>
  );
}
