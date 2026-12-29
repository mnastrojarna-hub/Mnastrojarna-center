"use client";
/**
 * Exporty této relace v panelu „Přehled“ (vlna 22, bod 22h; R26): stav, fáze, čas, soubor, velikost, kontrola a revize modelu –
 * `data-export-job`, `-state`, `-phase`, `-rev`, `-check`, `-cancel`. Průběh nad modelem kreslí společný zásobník
 * (w27oznameni/stack.tsx); trvalý záznam exportů je v dokumentu.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { cadLocale, tr } from "@/cad/i18n";
import { exportPhaseText } from "@/cad/engine/export-phases";
import { isFinal, runStateText, type RunEntry } from "@/cad/engine/run-queue";
import { appRuns } from "./run-host";

const secs = (ms: number) => (ms / 1000).toLocaleString(cadLocale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const kb = (b: number) => (b >= 1024 * 1024 ? `${(b / 1048576).toLocaleString(cadLocale(), { maximumFractionDigits: 1 })} MB` : b >= 1024 ? `${Math.round(b / 1024)} kB` : `${b} B`);

/** odběr trackeru běhů pro React (verze = počítadlo změn) */
export function useRuns(): number {
  return useSyncExternalStore(
    (f) => appRuns.subscribe(f),
    () => appRuns.version,
    () => 0,
  );
}

/** tikání hodin, dokud něco běží (čas běhu) */
function useTick(on: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [on]);
  return now;
}

const phaseLabel = (e: RunEntry, p: string) => exportPhaseText(p, e.result?.format ?? "");

/** jeden řádek úlohy exportu */
function ExportRow({ e, now }: { e: RunEntry; now: number }) {
  const ms = e.ms ?? (e.startedAt !== undefined ? now - e.startedAt : 0);
  const r = e.result ?? {};
  const state = e.state;
  const tone = state === "done" ? (r.check && !r.check.ok ? "text-amber-700" : r.check?.note ? "text-slate-700" : "text-emerald-700") : state === "error" ? "text-brand-600" : state === "cancelled" ? "text-[#6b7785]" : "text-sky-700";
  return (
    <li data-export-job={e.id} data-export-state={e.state} data-export-phase={e.phase ?? ""} data-export-rev={r.modelRev ?? ""} data-export-check={r.check ? (r.check.ok ? (r.check.note ? "unchecked" : "ok") : "fail") : "none"} data-export-file={r.file ?? ""} className="border-b border-[#edf1f5] py-1 last:border-0">
      <div className="flex items-center gap-2">
        <span className={`font-semibold ${tone}`}>{runStateText(state)}</span>
        <span className="min-w-0 flex-1 truncate" title={e.label}>
          {r.file ?? e.label}
        </span>
        <span className="font-mono tabular-nums text-[#6b7785]">{secs(ms)} s</span>
        {!isFinal(e.state) && (
          <button type="button" data-export-cancel onClick={() => appRuns.cancel(e.id)} className="rounded border border-[#cdd5de] px-1.5 text-[11px] hover:border-brand hover:text-brand">
            {tr("Zrušit")}
          </button>
        )}
      </div>
      <div className="text-[11px] text-[#6b7785]">
        {e.state === "running" && e.phase ? `${tr("fáze")}: ${phaseLabel(e, e.phase)}${e.progress ? ` ${e.progress.index + 1}/${e.progress.total}` : ""}` : null}
        {e.state === "queued" ? tr("čeká na dokončení dřívějšího běhu") : null}
        {isFinal(e.state) && e.phases.length ? e.phases.map((p) => `${phaseLabel(e, p.phase)} ${secs(p.ms ?? 0)} s${p.state !== "done" ? ` (${p.state === "cancelled" ? tr("zrušeno") : tr("chyba")})` : ""}`).join(" · ") : null}
      </div>
      {(r.bytes !== undefined || r.modelRev || r.check || r.note || e.error) && (
        <div className="text-[11px] text-[#4a5664]">
          {r.bytes !== undefined && r.written !== false ? kb(r.bytes) : null}
          {r.modelRev ? ` · ${tr("model")} ${r.modelRev}` : null}
          {r.check ? ` · ${state === "error" ? "✗" : r.check.ok ? (r.check.note ? "ℹ" : "✓") : "⚠"} ${r.check.text}` : null}
          {r.note ? ` · ${r.note}` : null}
          {e.error ? ` · ${e.error}` : null}
        </div>
      )}
    </li>
  );
}

/** exporty, které spustila automatika rodiny (R26): seznam se kvůli nim sám neotevře, průběh ukazuje pruh; chyba se ukáže */
export const quietExports = new Set<string>();

/** kolik exportů tahle relace má (bez nich a bez výstupů dokumentu se „Přehled“ nekreslí) */
export function useExportCount(): number {
  useRuns();
  return appRuns.list("export").length;
}

/** exporty této relace v panelu „Přehled“ (R26: místo plovoucího štítku vpravo dole) */
export function ExportHistory() {
  useRuns();
  const list = appRuns.list("export");
  const now = useTick(list.some((e) => !isFinal(e.state)));
  if (!list.length) return null;
  return (
    <div data-export-history={list.length} className="mt-2">
      <div className="mb-1 font-semibold">{tr("Průběh exportů ({0})", list.length)}</div>
      <ul>
        {list
          .slice(-6)
          .reverse()
          .map((e) => (
            <ExportRow key={e.id} e={e} now={now} />
          ))}
      </ul>
    </div>
  );
}
