"use client";
/**
 * Ukazatel běžícího výpočtu jádra: který prvek se právě počítá (k z n), uplynulý čas a tlačítko Zrušit.
 * Krátké výpočty (pod 0,3 s) se neukazují. U operací s počtem kroků (díl k z n) i procenta, pruh a odhad zbývajícího času. Zrušení ukončí jádro – dokument se vrací do stavu před výpočtem (řeší aplikace).
 */
import { useEffect, useState } from "react";
import { cad, type CadProgress } from "@/cad/client";
import { cadLocale, tr } from "@/cad/i18n";
import { onOpenProgress, openProgress } from "@/cad/w26vykon/open-progress";
import { drawStepText } from "@/cad/w27velky/progress";
import { buildWatchNow } from "./build-watch";

/** kolo 17f (majitel: „vždy nějaký loading, ať to nevypadá jako seklé“): ukazatel už po 0,3 s */
const SHOW_AFTER_MS = 300;
/** krok jednoho prvku delší než toto = ukazatel ukáže „bez průběhu N s“ */
const STALL_MS = 5_000;

/** popis běžící operace pro ukazatel i automatizaci */
export function progressLabel(p: CadProgress): string {
  if (p.op === "compare" && p.phase === "feature" && p.type === undefined && p.id === undefined) return tr("Porovnání {0}/{1}: {2}", p.index + 1, p.total, p.name ?? "");
  if (p.op === "compare" && p.phase === "start") return tr("Porovnávám s referenčním modelem…");
  if (p.op === "stepSplit" && p.type === "index") return tr("Čtu soubor STEP – {0} z {1} MB", Math.max(0, p.index + 1), p.total);
  if (p.op === "stepSplit") return p.phase === "feature" ? tr("Čtu strukturu sestavy STEP – díl {0}/{1}", p.index + 1, p.total) : tr("Čtu strukturu sestavy STEP…");
  if (p.op === "asmParts" && p.phase === "feature") return tr("Načítám díl {0}/{1}: {2}", p.index + 1, p.total, p.name ?? "");
  // vlna 26 (A8): velká sestava po dílech ve více jádrech
  if (p.type === "asm" && p.op === "export") return tr("Exportuji díl {0}/{1}: {2}", p.index + 1, p.total, p.name ?? "");
  if (p.type === "asm") return tr("Přesně kontroluji díl {0}/{1}: {2}", p.index + 1, p.total, p.name ?? "");
  // kroky uvnitř převodu STEP (bod 22h kolo 7, formats/export.ts writeStepFile): přenos tvaru / zápis textu / čtení souboru
  if (p.op === "export" && p.phase === "feature") return tr("Export – krok {0}/{1} převodu{2}", p.index + 1, p.total, p.name ? ` (${p.name})` : "");
  if ((p.op === "validity" || p.op === "exportStats") && p.phase === "feature") return tr("Přesná kontrola: plocha {0}/{1}", p.index + 1, p.total);
  if (p.op === "drawing" && p.phase === "feature" && p.type) return drawStepText(p.type, p.index, p.total);
  if (p.phase === "feature") return tr("Počítám prvek {0}/{1}: {2}", p.index + 1, p.total, p.name ?? "");
  if (p.phase === "mesh") return tr("Počítám síť modelu…");
  if (p.op === "drawing") return tr("Počítám pohledy výkresu…");
  if (p.op === "export") return tr("Připravuji export…");
  if (p.op === "validity") return tr("Přesná kontrola platnosti…");
  if (p.op === "interference") return tr("Počítám kolize…");
  if (p.op === "clashDetail") return tr("Třídím kolize (šroub v závitu / skutečné)…");
  if (p.op === "asmParts") return tr("Počítám díly sestavy…");
  return tr("Počítám model…");
}

// kolo 17f: Intl.NumberFormat se staví jednou na jazyk a přesnost (toLocaleString s volbami ho stavěl při každém překreslení – stovky ms)
const fmts = new Map<string, Intl.NumberFormat>();
const secs = (ms: number) => {
  const d = ms < 10_000 ? 1 : 0;
  const k = `${cadLocale()}|${d}`;
  let f = fmts.get(k);
  if (!f) fmts.set(k, (f = new Intl.NumberFormat(cadLocale(), { minimumFractionDigits: d, maximumFractionDigits: d })));
  return f.format(ms / 1000);
};

export function ComputeChip({ onCancel }: { onCancel: () => void }) {
  const [p, setP] = useState<CadProgress | null>(() => openProgress() ?? cad.progress());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    // vlna 26 (A9): otevření sestavy jako celek má přednost před průběhem jednotlivého jádra
    const show = () => setP(openProgress() ?? cad.progress());
    const a = cad.onProgress(show);
    const b = onOpenProgress(show);
    return () => {
      a();
      b();
    };
  }, []);
  // vlna 27: ozdobné animace za výpočtu stojí (globals.css). Kreslila by se kvůli nim celá stránka 60× za sekundu a hlavní vlákno by
  // čekalo na procesor zabraný jádrem (při prvním výpočtu po startu i přes 200 ms).
  const busy = !!p;
  useEffect(() => {
    document.documentElement.toggleAttribute("data-mncad-busy", busy);
    return () => document.documentElement.removeAttribute("data-mncad-busy");
  }, [busy]);
  useEffect(() => {
    if (!p) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [p]);
  if (!p) return null;
  const total = now - p.startedAt;
  if (total < SHOW_AFTER_MS) return null;
  const feat = Math.max(0, now - p.featureAt);
  const bw = buildWatchNow()?.state(now);
  // průběh v krocích: procenta a odhad zbývajícího času (od 2. kroku a po 1,5 s – dřív je odhad nespolehlivý)
  const done = p.phase === "feature" && p.total > 0 ? Math.min(p.total, Math.max(0, p.index + 1)) : 0;
  const pct = p.phase === "feature" && p.total > 0 ? Math.round((done / p.total) * 100) : null;
  const eta = pct != null && done >= 2 && total > 1500 && done < p.total ? ((total / done) * (p.total - done)) : null;
  // telefon: popis a Zrušit na prvním řádku, procenta a časy pod nimi (vlna 26 – dřív bylo Zrušit za okrajem obrazovky)
  return (
    <div
      role="status"
      aria-live="polite"
      data-compute={p.phase}
      data-compute-pct={pct ?? undefined}
      className="cad-okno-telo cad-male pointer-events-auto fixed bottom-12 left-1/2 z-[70] flex w-max max-w-[calc(100vw-24px)] -translate-x-1/2 flex-wrap items-center gap-x-3 gap-y-1 rounded-md sm:flex-nowrap border border-[#cdd5de] bg-white px-3 py-2 text-[12.5px] text-[#1f2933] shadow-lg"
    >
      <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-amber-500" />
      <span className="min-w-0 max-w-[calc(100vw-160px)] flex-1 truncate sm:max-w-none sm:flex-initial" data-compute-label>
        {progressLabel(p)}
      </span>
      {pct != null ? (
        <span className="order-3 flex shrink-0 items-center gap-1.5 font-mono sm:order-none tabular-nums text-[#6b7785]">
          <span className="relative h-1.5 w-16 overflow-hidden rounded-full bg-[#e3e8ee]" aria-hidden>
            <span className="absolute inset-0 origin-left rounded-full bg-brand transition-transform duration-200" style={{ transform: `scaleX(${pct / 100})` }} />
          </span>
          {pct} %{eta != null ? ` · ${tr("zbývá ~{0} s", secs(eta))}` : ""}
        </span>
      ) : null}
      <span className="order-3 shrink-0 font-mono sm:order-none tabular-nums text-[#6b7785]" title={tr("čas tohoto kroku · celkový čas výpočtu")}>
        {p.phase === "feature" && total - feat > 500 ? `${secs(feat)} s · ` : ""}
        {tr("celkem {0} s", secs(total))}
      </span>
      {/* vlna 25 A06: revize, nad kterou stavba počítá, a čas od posledního průběhu (dlouhý krok jednoho prvku) */}
      {p.op === "build" && bw?.rev ? (
        <span className="order-3 shrink-0 font-mono sm:order-none text-[11px] text-[#6b7785]" data-compute-rev={bw.rev} data-compute-stall={feat > STALL_MS ? Math.round(feat / 1000) : undefined} title={tr("revize modelu, nad kterou výpočet běží · čas od posledního hlášení průběhu")}>
          {bw.rev}
          {feat > STALL_MS ? ` · ${tr("bez průběhu {0} s", secs(feat))}` : ""}
        </span>
      ) : null}
      {/* vlna 26 (A9): čas od posledního pokroku i u ostatních operací (díl k z n, kolize, export) */}
      {p.op !== "build" && feat > STALL_MS ? (
        <span className="order-3 shrink-0 font-mono sm:order-none text-[11px] text-[#6b7785]" data-compute-stall={Math.round(feat / 1000)} title={tr("čas od posledního hlášení průběhu – výpočet dál běží")}>
          {tr("bez průběhu {0} s", secs(feat))}
        </span>
      ) : null}
      <button type="button" data-compute-cancel onClick={onCancel} className="shrink-0 rounded border border-[#cdd5de] px-3 py-1.5 font-medium sm:px-2 sm:py-0.5 hover:border-brand hover:text-brand" title={tr("Ukončí výpočet a vrátí dokument do stavu před ním")}>
        {tr("Zrušit")}
      </button>
    </div>
  );
}
