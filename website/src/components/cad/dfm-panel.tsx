"use client";
/**
 * Panel Vyrobitelnost (vlna 26, AU26-11): kontrola dílu podle technologie. Fakta o tělese spočítá jádro jednou pro danou
 * geometrii (`cad.dfm`), nálezy se z nich odvodí hned – změna technologie ani meze jádro znovu nepouští. Klik na nález
 * vybere jeho plochy a přiblíží místo. Nálezy jen upozorňují; panel nikdy neříká „vyrobitelné“.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { cad } from "@/cad/client";
import { geometrySig } from "@/cad/engine/result-key";
import { tr } from "@/cad/i18n";
import type { Settings } from "@/cad/settings";
import type { CadDoc, Vec3 } from "@/cad/types";
import { checkDfm } from "@/cad/w26vyroba/dfm-check";
import { DFM_LIMITS, DFM_TECHS, limitsOf, limitsOfTech, type DfmFacts, type DfmFinding, type DfmLimitKey, type DfmTech } from "@/cad/w26vyroba/dfm-types";
import { checkLabel, findingText, limitLabel, limitUnit, stateText, techLabel, verdictText, whereText } from "@/cad/w26vyroba/dfm-text";
import { reportGuiError } from "./gui-error-report";
import { Num } from "./props";
import { Btn, FloatPanel } from "./ui";

export type DfmPrefs = NonNullable<Settings["dfm"]>;

export function DfmPanel({ doc, prefs, onPrefs, onPick, onClose }: { doc: CadDoc; prefs: DfmPrefs | undefined; onPrefs: (p: DfmPrefs) => void; onPick: (faces: number[], at: Vec3 | null) => void; onClose: () => void }) {
  const [facts, setFacts] = useState<{ sig: string; f: DfmFacts } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const [phone] = useState(() => typeof window !== "undefined" && window.innerWidth < 640);
  const [size] = useState(() => (typeof window === "undefined" ? { w: 340, y: 12 } : { w: Math.min(340, window.innerWidth - 16), y: window.innerWidth < 640 ? Math.max(12, Math.round(window.innerHeight * 0.36)) : 12 }));
  const sig = geometrySig(doc);
  const tech = prefs?.tech ?? "auto";
  const limits = useMemo(() => limitsOf(prefs?.limits), [prefs?.limits]);
  const run = useCallback(async () => {
    setBusy(true);
    setErr(null);
    setActive(null);
    try {
      setFacts({ sig, f: await cad.dfm(doc) });
    } catch (e) {
      reportGuiError("model.dfm", e);
      setErr(tr("Kontrola se nepovedla. Zkuste ji spustit znovu."));
    } finally {
      setBusy(false);
    }
  }, [doc, sig]);
  // otevření panelu = kontrola; po změně modelu ji spustí tlačítko (velký díl by se jinak měřil po každém kroku)
  useEffect(() => {
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const stale = !!facts && facts.sig !== sig;
  const empty = facts?.f.why === "empty";
  const rep = useMemo(() => (facts && !empty ? checkDfm(doc, facts.f, tech, limits) : null), [facts, empty, doc, tech, limits]);
  const pick = (f: DfmFinding) => {
    setActive(f.n);
    onPick(f.faces, f.at);
  };
  const setLimit = (k: DfmLimitKey, v: number) => {
    const next: DfmPrefs["limits"] = { ...prefs?.limits, [k]: v };
    if (v === DFM_LIMITS[k].def) delete next[k];
    onPrefs({ ...prefs, limits: next });
  };
  const shown = rep?.tech ?? (tech === "auto" ? "machining" : tech);
  const own = limitsOfTech(shown).some((k) => limits[k] !== DFM_LIMITS[k].def);
  return (
    <FloatPanel title={tr("Vyrobitelnost")} icon="dfm" tone="tool" onClose={onClose} width={size.w} initial={{ x: phone ? 8 : 12, y: size.y }}>
      <div data-dfm-panel data-dfm-state={busy ? "busy" : err ? "error" : stale ? "stale" : rep ? "done" : "empty"} data-dfm-findings={rep?.findings.length} data-dfm-tech={shown} className={phone ? "max-h-[34vh] overflow-y-auto" : "max-h-[66vh] overflow-y-auto"}>
        <label className="flex items-center justify-between gap-2 text-[12px]">
          <span className="text-[#5b6776]">{tr("Technologie")}</span>
          <select data-dfm-select aria-label={tr("Technologie")} value={tech} onChange={(e) => { setActive(null); onPrefs({ ...prefs, tech: e.target.value as DfmTech | "auto" }); }} className="min-h-8 flex-1 rounded border border-[#cfd6de] bg-white px-2 text-[12.5px]">
            {(["auto", ...DFM_TECHS] as const).map((t) => (
              <option key={t} value={t}>{t === "auto" && rep?.auto ? `${techLabel(t)} (${techLabel(rep.tech)})` : techLabel(t)}</option>
            ))}
          </select>
        </label>
        {busy && <p role="status" className="mt-2 text-[12px] text-[#5b6776]">{tr("Měřím díl…")}</p>}
        {err && <p role="alert" className="mt-2 rounded bg-brand/10 px-2 py-1 text-[12px] text-brand-600">{err}</p>}
        {empty && <p className="mt-2 text-[12px] text-[#5b6776]">{tr("Díl nemá žádné těleso.")}</p>}
        {(stale || err) && !busy && (
          <div className="mt-2 rounded border border-amber-300 bg-amber-50 px-2 py-1.5 text-[12px]">
            {stale && <p className="mb-1">{tr("Díl se od kontroly změnil.")}</p>}
            <Btn onClick={() => void run()} className="w-full">{tr("Zkontrolovat znovu")}</Btn>
          </div>
        )}
        {rep && !busy && (
          <div className={stale ? "opacity-50" : undefined}>
            <p data-dfm-verdict className="mt-2 text-[12.5px] font-semibold">{verdictText(rep)}</p>
            <ul className="mt-1 space-y-1">
              {rep.findings.map((f) => {
                const t = findingText(f, rep);
                return (
                  <li key={f.n}>
                    <button type="button" data-dfm-finding={f.check} disabled={stale} aria-pressed={active === f.n} title={tr("Ukázat v modelu")} onClick={() => pick(f)} className={`w-full rounded border px-2 py-1.5 text-left text-[12px] leading-snug ${active === f.n ? "border-[#2563eb] bg-blue-50" : "border-[#e3e8ee] bg-white hover:bg-[#f3f6f9]"}`}>
                      <span className="block font-medium text-[#26303b]">{f.count > 1 ? `${f.count}× ` : ""}{t.what}</span>
                      <span className="block text-[11.5px] text-[#5b6776]">{tr("proč: {0}", t.why)}</span>
                      <span className="block text-[11.5px] text-[#26303b]">{tr("návrh: {0}", t.fix)}</span>
                      <span className="block font-mono text-[10.5px] text-[#6b7785]">{whereText(f)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <details data-dfm-checks open={!phone} className="mt-2 border-t border-[#edf1f5] pt-1.5">
              <summary className="cursor-pointer text-[12px] font-medium">{tr("Co se kontrolovalo ({0})", rep.checks.length)}</summary>
              <ul className="mt-1 space-y-0.5 text-[11.5px]">
                {rep.checks.map((c) => (
                  <li key={c.id} data-dfm-check={c.id} data-dfm-check-state={c.why?.length && c.state !== "found" ? "undetermined" : c.state} className="leading-snug">
                    <span className="text-[#26303b]">{checkLabel(c.id)}: </span>
                    <span className={c.state === "found" ? "font-medium text-brand-600" : c.why?.length ? "text-[#8a5300]" : "text-[#5b6776]"}>{stateText(c)}</span>
                  </li>
                ))}
              </ul>
            </details>
          </div>
        )}
        <details data-dfm-limits className="mt-2 border-t border-[#edf1f5] pt-1.5">
          <summary className="cursor-pointer text-[12px] font-medium">{own ? tr("Meze (upravené)") : tr("Meze")}</summary>
          <div className="mt-1 space-y-1">
            {limitsOfTech(shown).map((k) => (
              <div key={k} data-dfm-limit={k}>
                <Num label={limitLabel(k)} value={limits[k]} min={DFM_LIMITS[k].min} max={DFM_LIMITS[k].max} step={DFM_LIMITS[k].unit === "it" ? 1 : 0.1} suffix={limitUnit(k)} onChange={(v) => setLimit(k, DFM_LIMITS[k].unit === "it" ? Math.round(v) : v)} />
              </div>
            ))}
            {own && <Btn onClick={() => onPrefs({ ...prefs, limits: Object.fromEntries(Object.entries(prefs?.limits ?? {}).filter(([k]) => !limitsOfTech(shown).includes(k as DfmLimitKey))) })} className="w-full">{tr("Vrátit výchozí meze")}</Btn>}
          </div>
        </details>
        <p className="mt-2 text-[10.5px] leading-snug text-[#6b7785]">{tr("Nálezy jen upozorňují a nic neblokují. Upnutí, tuhost, materiál ani cenu kontrola neposuzuje.")}</p>
      </div>
    </FloatPanel>
  );
}
