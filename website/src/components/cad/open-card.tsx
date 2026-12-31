"use client";
/**
 * Otevírání sdíleného odkazu nebo sestavy z cloudu přes celé okno (VE28-18, majitel na iPhonu 31. 12.): dokud se model
 * stahoval, bylo vidět jen prázdné okno „Nový díl“ a klepnutí začínalo nový díl. Karta drží až do otevření dokumentu,
 * ukazuje stažené MB a jde zrušit.
 */
import { cadLocale, tr } from "@/cad/i18n";

export type OpenLoad = { loaded: number; total: number | null; /** vše staženo, dešifruje se a rozbaluje */ unpack?: boolean; cancel: () => void };

const mb = (n: number) => (n / 1048576).toLocaleString(cadLocale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function OpenCard({ load }: { load: OpenLoad }) {
  const { loaded, total, unpack } = load;
  const pct = unpack ? 100 : total ? Math.min(100, Math.round((loaded / total) * 100)) : null;
  const line = unpack ? tr("Staženo, připravuji zobrazení…") : total ? tr("Staženo {0} z {1} MB", mb(loaded), mb(total)) : loaded ? tr("Staženo {0} MB", mb(loaded)) : tr("Připojuji se…");
  return (
    <div data-open-card role="dialog" aria-modal="true" aria-label={tr("Otevírám sdílený dokument…")} className="fixed inset-0 z-[90] flex items-center justify-center bg-ink-700/45 p-4">
      <div className="w-full max-w-sm rounded-xl border border-ink-700/15 bg-white p-5 text-ink-700 shadow-2xl">
        <div className="text-lg font-bold">{tr("Otevírám sdílený dokument…")}</div>
        <div data-open-card-line aria-live="polite" className="mt-1 text-sm text-ink-700/75">{line}</div>
        <div role="progressbar" aria-valuemin={0} aria-valuemax={100} {...(pct === null ? {} : { "aria-valuenow": pct })} className="mt-3 h-2 overflow-hidden rounded-full bg-ink-700/10">
          <div className={`h-full rounded-full bg-brand-500 ${pct === null || unpack ? "animate-pulse" : "transition-[width]"}`} style={{ width: `${pct ?? 30}%` }} />
        </div>
        <button type="button" data-open-card-cancel onClick={load.cancel} className="mt-4 min-h-11 w-full rounded-lg border border-ink-700/20 px-4 text-sm font-medium hover:bg-ink-700/5">
          {tr("Zrušit")}
        </button>
      </div>
    </div>
  );
}
