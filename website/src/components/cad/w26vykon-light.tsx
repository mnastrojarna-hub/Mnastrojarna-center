"use client";
/**
 * Odlehčený režim dílů sestavy v aplikaci (vlna 26, A2) a volba rychlého znovuotevření (A1).
 *
 * Díl velké sestavy se zobrazuje, vybírá a počítá do kusovníku jen ze sítě; přesné těleso si jádro postaví samo, až ho některá
 * operace potřebuje (měření, vazba, kolize, export). Stav je vidět u dílu ve stromu a ve vlastnostech.
 */
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { sourceKey } from "@/cad/assembly";
import { cad } from "@/cad/client";
import { cadLocale, tr } from "@/cad/i18n";
import { liteCache, liteEnabled, setLiteEnabled, wipeLite } from "@/cad/w26vykon/lite-idb";
import type { AsmComponent } from "@/cad/types";
import { isCancelled } from "@/cad/kernel-client";
import { reportGuiError } from "./gui-error-report";
import type { RMenuEntry } from "./ribbon";
import { quiet } from "@/cad/w28hlaseni/quiet";

const EMPTY: ReadonlySet<string> = new Set();
const useLight = () => useSyncExternalStore(cad.onLight, cad.lightParts, () => EMPTY);
const EXPLAIN = () => tr("Odlehčený díl: zobrazení, výběr a kusovník jedou ze sítě. Přesné těleso se načte samo při měření, vazbě, kolizi nebo exportu.");

/** načte přesné těleso dílu do jádra (jinak se načte samo při první přesné operaci) */
export const loadExact = (c: AsmComponent) => cad.asmParts([{ key: sourceKey(c.source), source: c.source }]);

/** značka u dílu ve stromu; jen v sestavě, která odlehčené díly má */
export function LightChip({ c }: { c: AsmComponent }) {
  const all = useLight();
  // klíč se počítá jen u dílů ze souboru (u nich je uložený v paměti) – jiné díly odlehčené nebývají
  const light = all.size > 0 && c.source.kind === "file" && all.has(sourceKey(c.source));
  if (!light) return null;
  return (
    <span data-light-chip className="shrink-0 rounded bg-[#eef2f6] px-1 text-[10px] text-[#5b6776]" title={EXPLAIN()}>
      {tr("odlehčený")}
    </span>
  );
}

/** souhrn nad stromem sestavy: kolik dílů je odlehčených */
export function LightInfo({ keys, missing = 0, full, onResume }: { keys: { key: string }[]; missing?: number; /** nenačetly se, protože je plná paměť na zobrazení (B3) */ full?: boolean; onResume?: () => void }) {
  const all = useLight();
  const n = useMemo(() => (all.size ? keys.filter((l) => all.has(l.key)).length : 0), [all, keys]);
  // otevírání zrušené v půlce: díly bez sítě a cesta, jak je dočíst
  if (missing > 0)
    return (
      <div data-asm-missing={missing} data-asm-full={full || undefined} className="flex items-center gap-2 border-b border-[#f1d9a7] bg-[#fff8e6] px-3 py-1.5 text-[11.5px] leading-snug text-[#7a5600]">
        <span className="min-w-0 flex-1">{tr("Nenačtené díly: {0} z {1}.", missing.toLocaleString(cadLocale()), keys.length.toLocaleString(cadLocale()))}{full ? ` ${tr("Paměť na zobrazení je plná. Skryjte díly, které teď nepotřebujete – uvolní místo a další se načtou samy.")}` : ""}</span>
        <button type="button" data-asm-resume onClick={onResume} className="shrink-0 rounded border border-[#e0c078] bg-white px-2 py-1 font-semibold hover:bg-[#fff3d0]">
          {full ? tr("Přidat paměť a načíst") : tr("Načíst zbývající")}
        </button>
      </div>
    );
  if (!n) return null;
  return (
    <p data-light-info data-light={n} data-exact={keys.length - n} className="border-b border-[#e3e8ee] bg-[#f6f8fa] px-3 py-1.5 text-[11.5px] leading-snug text-[#4a5664]" title={EXPLAIN()}>
      {tr("Odlehčený režim: {0} z {1} dílů. Přesné těleso se načte samo, až bude potřeba.", n.toLocaleString(cadLocale()), keys.length.toLocaleString(cadLocale()))}
    </p>
  );
}

/** položka místní nabídky komponenty (strom i 3D okno) */
export function lightMenu(c: AsmComponent, flash: (t: string) => void): RMenuEntry[] {
  if (c.source.kind !== "file" || !cad.lightParts().has(sourceKey(c.source))) return [];
  return [{ id: "exact", label: tr("Načíst přesné těleso"), icon: "exactBody", hint: EXPLAIN(), onClick: () => void runExact(c, flash) } as RMenuEntry];
}
async function runExact(c: AsmComponent, flash: (t: string) => void) {
  try {
    const [r] = await loadExact(c);
    const bad = r?.result.status.find((s) => !s.ok);
    if (bad) reportGuiError("open.exact-body", bad.error);
    flash(bad ? tr("Přesné těleso dílu „{0}“ se nepodařilo načíst: {1}", c.name, bad.error ?? "") : tr("Díl „{0}“ má přesné těleso.", c.name));
  } catch (e) {
    if (!isCancelled(e)) reportGuiError("open.exact-body", e);
    flash((e as Error).message);
  }
}

/** řádek ve vlastnostech komponenty */
export function LightProp({ c }: { c: AsmComponent }) {
  const all = useLight();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (c.source.kind !== "file") return null;
  const light = all.has(sourceKey(c.source));
  return (
    <div data-light-prop={light ? "lightweight" : "exact"} className="rounded border border-[#e3e8ee] bg-[#f6f8fa] px-2 py-1.5 text-[11.5px] text-[#4a5664]">
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1">{light ? tr("Geometrie: odlehčená (síť)") : tr("Geometrie: přesné těleso")}</span>
        {light && (
          <button
            type="button"
            data-light-load
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void runExact(c, setErr).finally(() => setBusy(false));
            }}
            className="shrink-0 rounded border border-[#cfd6de] bg-white px-2 py-1 text-[11.5px] hover:bg-[#f3f6f9] disabled:opacity-50"
          >
            {busy ? tr("Načítám…") : tr("Načíst přesně")}
          </button>
        )}
      </div>
      {light && !err && <p className="mt-0.5 text-[11px] text-[#6b7785]">{tr("Měření, vazby, kolize a export si přesné těleso načtou samy.")}</p>}
      {err && <p className="mt-0.5 text-[11px]">{err}</p>}
    </div>
  );
}

/** Nastavení → Soubory: rychlé znovuotevření sestav (mezipaměť teselací) – výchozí vypnuto */
export function LiteCacheSetting() {
  // skutečný stav hned při prvním vykreslení: políčko, které se na okamžik ukáže vypnuté, by klik „vypnout“ naopak minul
  const [on, setOn] = useState(liteEnabled);
  const [size, setSize] = useState<{ count: number; bytes: number } | null>(null);
  const [free, setFree] = useState<number | null>(null);
  useEffect(() => void navigator.storage?.estimate?.().then((e) => setFree(e.quota === undefined ? null : Math.max(0, e.quota - (e.usage ?? 0))), (bug0) => quiet(bug0, "w26vykon-light.LiteCacheSetting", undefined)), []);
  useEffect(() => {
    if (on) void liteCache()?.size().then(setSize, () => setSize(null));
    else setSize(null);
  }, [on]);
  return (
    <div className="border-t border-[#e3e8ee] pt-3">
      <label className="flex items-start gap-2 text-[12.5px]">
        <input type="checkbox" data-lite-cache checked={on} onChange={(e) => { const v = e.target.checked; setOn(v); void setLiteEnabled(v); }} className="mt-0.5 h-4 w-4 accent-[#E03930]" />
        <span>
          <strong>{tr("Rychlé znovuotevření velkých sestav")}</strong>
          <span className="block text-[12px] leading-relaxed text-[#4a5664]">
            {tr("Zobrazovací sítě dílů se uloží v tomto prohlížeči, takže stejný soubor STEP se příště otevře mnohem rychleji. Neukládají se názvy ani soubor; data jsou zašifrovaná a otevře je jen ten, kdo má stejný soubor. Vypnutím se smažou.")}
          </span>
          {on && size && <span className="block text-[11.5px] text-[#6b7785]">{tr("Uloženo: {0} dílů, {1} MB", size.count, (size.bytes / 1048576).toLocaleString(cadLocale(), { maximumFractionDigits: 1 }))}{free !== null ? ` · ${tr("volno: {0} GB", (free / 1073741824).toLocaleString(cadLocale(), { maximumFractionDigits: 1 }))}` : ""}</span>}
        </span>
      </label>
      {on && !!size?.count && (
        <button type="button" data-lite-wipe onClick={() => void wipeLite().then(() => setSize({ count: 0, bytes: 0 }))} className="ml-6 mt-1.5 rounded border border-[#cdd5de] px-2 py-1 text-[12px] hover:border-brand hover:text-brand">
          {tr("Smazat uložené sestavy z počítače")}
        </button>
      )}
    </div>
  );
}
