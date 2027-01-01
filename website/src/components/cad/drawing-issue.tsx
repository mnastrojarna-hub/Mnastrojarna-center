"use client";
/**
 * Vydání listu ve výkresovém prostředí (vlna 22, bod 20 – cad/doc-outputs.ts; text `výkres vydat`):
 *  * odznak na záložce listu – „rev. A“ (vydaný z nynějšího modelu) / „⚠ rev. A“ (vydaný ze starší revize modelu);
 *  * pruh nad listem u zastaralého vydaného listu: z jaké revize modelu byl vydán, jaká je teď, „Přepočítat“ (přepočítat vše)
 *    a „Vydat novou revizi B“;
 *  * oddíl u tabulky revizí: stav vydání a tlačítko „Vydat list jako rev. X“ / „Zrušit vydání“.
 * Žádný zelený stav: vydaný list z nynějšího modelu je neutrální „odpovídá modelu r·…“.
 */
import { defaultIssueRev, fmtDate, nextRev, nowRev, sheetIssueLine, sheetState, type ModelId } from "@/cad/doc-outputs";
import { tr } from "@/cad/i18n";
import { guiAdvice } from "@/cad/gui-advice";
import type { Outdated } from "@/cad/drawing-recompute";
import type { CadDoc, DrawingDoc } from "@/cad/types";
import { cn } from "@/lib/cn";

/** odznak vydání na záložce listu */
export function IssueBadge({ doc, sheet, mid }: { doc: CadDoc; sheet: Pick<DrawingDoc, "issued"> | undefined; mid: ModelId | null }) {
  if (!sheet?.issued || !mid) return null;
  const stale = sheetState(doc, sheet, mid) === "stale";
  const is = sheet.issued;
  const title = stale ? tr("Vydáno jako rev. {0} z modelu {1} ({2}) – model je teď {3}: list je zastaralý", is.rev, is.modelRev, fmtDate(is.at), nowRev(is, mid)) : tr("Vydáno jako rev. {0} z modelu {1} ({2}) – odpovídá modelu", is.rev, is.modelRev, fmtDate(is.at));
  return (
    <span data-sheet-issued={is.rev} data-sheet-stale={stale ? "1" : undefined} title={title} className={cn("rounded px-1 text-[10px] font-semibold leading-4", stale ? "bg-amber-100 text-amber-800 ring-1 ring-amber-300" : "bg-ink-700/10 text-ink-700/70")}>
      {stale ? "⚠ " : ""}
      {tr("rev. {0}", is.rev)}
    </span>
  );
}

/** pruh nad listem: vydaný list ze starší revize modelu */
export function StaleSheetBanner({ doc, sheet, mid, onIssue, onRecompute }: { doc: CadDoc; sheet: DrawingDoc | undefined; mid: ModelId | null; onIssue?: (rev: string) => void; onRecompute?: () => void }) {
  if (!sheet?.issued || !mid || sheetState(doc, sheet, mid) !== "stale") return null;
  const is = sheet.issued;
  const next = nextRev(is.rev);
  return (
    <div role="alert" data-drawing-stale-banner={is.rev} className="flex shrink-0 flex-wrap items-center gap-2 border-b border-amber-300 bg-amber-50 px-3 py-1.5 text-[12px] text-amber-900">
      <span className="font-semibold">⚠ {tr("Model se změnil po vydání rev. {0}", is.rev)}</span>
      <span>{tr("List byl vydán z modelu {0} ({1}), model je teď {2}. List ukazuje nynější model – soubor s písmenem {3} by měl jiný obsah než vydaný papír.", is.modelRev, fmtDate(is.at), nowRev(is, mid), is.rev)}</span>
      <span className="ml-auto flex gap-1.5">
        {onRecompute && (
          <button type="button" data-stale-recompute onClick={onRecompute} className="rounded border border-amber-400 bg-white px-2 py-0.5 hover:border-brand hover:text-brand">
            {tr("Přepočítat")}
          </button>
        )}
        {onIssue && (
          <button type="button" data-issue-new={next} onClick={() => onIssue(next)} className="rounded border border-brand bg-brand px-2 py-0.5 font-semibold text-white hover:bg-brand/90">
            {tr("Vydat novou revizi {0}", next)}
          </button>
        )}
      </span>
    </div>
  );
}

/** oddíl „Vydání listu“ u tabulky revizí: stav a tlačítka */
export function IssueSection({ doc, sheet, mid, onIssue, onWithdraw }: { doc: CadDoc; sheet: DrawingDoc; mid: ModelId | null; onIssue?: (rev: string) => void; onWithdraw?: () => void }) {
  if (!mid) return null;
  const st = sheetState(doc, sheet, mid);
  const rev = defaultIssueRev(doc, sheet, mid);
  return (
    <div data-issue-section={st} className={cn("mt-2 rounded border p-1.5 text-[11.5px] leading-snug", st === "stale" ? "border-amber-300 bg-amber-50 text-amber-900" : "border-ink-700/10 text-ink-700/70")}>
      <div data-issue-state>{guiAdvice(sheetIssueLine(doc, sheet, mid))}</div>
      <div className="mt-1 flex gap-1">
        {onIssue && st !== "current" && (
          <button type="button" data-issue-btn={rev} onClick={() => onIssue(rev)} className="flex-1 rounded border border-ink-700/20 py-0.5 hover:border-brand hover:text-brand">
            {tr("Vydat list jako rev. {0}", rev)}
          </button>
        )}
        {onWithdraw && sheet.issued && (
          <button type="button" data-issue-withdraw onClick={onWithdraw} className="rounded border border-ink-700/15 px-2 py-0.5 text-ink-700/60 hover:border-brand hover:text-brand">
            {tr("Zrušit vydání")}
          </button>
        )}
      </div>
    </div>
  );
}

/* ───────────────────────── přepočet výkresu po změně modelu (vlna 24, R15) ───────────────────────── */

/**
 * Výrazný pruh přes horní okraj listu (R15a): „Model se změnil – Přepočítat výkres“ v korporátní červené, velké tlačítko
 * (na telefonu přes celou šířku). Ukáže se na každém listu, jehož razítko přepočtu je ze starší revize modelu.
 */
export function OutdatedBanner({ od, busy, onRecompute, strip }: { od: Outdated | null; busy?: boolean; onRecompute?: () => void; strip?: boolean }) {
  if (!od) return null;
  // přes list (počítač, tablet) – nebo na telefonu pruh přes celou šířku okna nad panelem a listem (plocha listu je tam úzká)
  const where = strip ? { "data-drawing-outdated-strip": od.to, className: "flex w-full sm:hidden" } : { "data-drawing-outdated": od.to, className: "absolute inset-x-0 top-0 z-30 hidden sm:flex" };
  return (
    <div role="alert" {...where} data-drawing-outdated-from={od.from} className={cn(where.className, "flex-wrap items-center gap-x-3 gap-y-1.5 border-b-4 border-brand-600 bg-brand px-3 py-2 text-white shadow-[0_6px_24px_rgba(0,0,0,.35)] sm:px-4")} onPointerDown={(e) => e.stopPropagation()}>
      <span className="text-[16px] font-bold leading-tight">⟳ {tr("Model se změnil")}</span>
      <span className="min-w-0 flex-1 text-[12.5px] leading-snug opacity-95">{tr("Výkres je spočítaný z modelu {0}, model je teď {1}. Po přepočtu dostanou kóty nové hodnoty – tolerance, uložení a styl zůstanou; kóty bez geometrie se vypíšou jako osiřelé.", od.from, od.to)}</span>
      {onRecompute && (
        <button type="button" data-drawing-recompute={strip ? "strip" : "sheet"} disabled={busy} onClick={onRecompute} className="min-h-[44px] w-full rounded-lg bg-white px-5 py-2 text-[15px] font-bold text-brand shadow-md ring-2 ring-white/60 hover:bg-white/90 disabled:cursor-wait disabled:opacity-70 sm:w-auto">
          {busy ? tr("Počítám…") : tr("Přepočítat výkres")}
        </button>
      )}
    </div>
  );
}

/** Značka zastaralého listu přes list (zešedlý list – R15a): velký nápis uprostřed, neblokuje klikání */
export function OutdatedMark({ od }: { od: Outdated | null }) {
  if (!od) return null;
  return (
    <div data-drawing-outdated-mark className="pointer-events-none absolute inset-0 z-20 grid place-items-center">
      <span className="-rotate-12 rounded-lg border-4 border-brand/70 bg-white/70 px-6 py-3 text-[22px] font-black uppercase tracking-wide text-brand/80 shadow-lg sm:text-[30px]">{tr("Zastaralý výkres")}</span>
    </div>
  );
}

/** Odznak na záložce zastaralého listu */
export function OutdatedBadge({ od }: { od: Outdated | null }) {
  if (!od) return null;
  return (
    <span data-sheet-outdated={od.to} title={tr("Model se změnil (list z modelu {0}, model je teď {1}) – otevřete list a přepočítejte výkres", od.from, od.to)} className="rounded bg-brand px-1 text-[10px] font-bold leading-4 text-white">
      ⟳
    </span>
  );
}

/**
 * Seznam osiřelých kót (R15b): kóty, jejichž geometrie po změně modelu zanikla – zůstávají na listu červeně; u každé
 * „Připojit jinam“ (výběr nové geometrie nástrojem Kóta – id, tolerance a text zůstanou) a „Smazat“.
 */
export function OrphanStrip({ items, picking, onAttach, onDelete }: { items: { id: string; ref: string; label: string; view: string; /** nejpravděpodobnější nová geometrie (w28hlaseni/reattach.ts) */ offer?: { label: string; apply: () => void } }[]; picking?: string | null; onAttach: (id: string, ref: string) => void; onDelete: (id: string) => void }) {
  if (!items.length) return null;
  return (
    <div data-drawing-orphans={items.length} className="flex shrink-0 flex-wrap items-center gap-2 border-b border-red-300 bg-red-50 px-3 py-1.5 text-[12px] text-red-900">
      <span className="font-semibold">⚠ {tr("Osiřelé kóty ({0})", items.length)}</span>
      <span className="text-red-800/80">{tr("geometrie po změně modelu zanikla – kóta zůstává červeně, připojte ji jinam nebo smažte")}</span>
      {items.map((x) => (
        <span key={x.id} data-orphan={x.ref} className="flex items-center gap-1 rounded-md border border-red-300 bg-white px-1.5 py-0.5">
          <span className="font-mono text-[11.5px]">{x.ref} {x.label}</span>
          <span className="text-red-800/60">({x.view})</span>
          {x.offer ? (
            <button type="button" data-orphan-offer={x.ref} title={tr("nejbližší odpovídající geometrie v pohledu – hodnota bude z modelu, tolerance zůstane")} onClick={x.offer.apply} className="min-h-[28px] rounded bg-emerald-700 px-2 text-[11.5px] font-semibold text-white hover:bg-emerald-800">
              {tr("Připojit k {0}", x.offer.label)}
            </button>
          ) : null}
          <button type="button" data-orphan-attach={x.ref} onClick={() => onAttach(x.id, x.ref)} className={cn("min-h-[28px] rounded bg-red-600 px-2 text-[11.5px] font-semibold text-white hover:bg-red-700", picking === x.id && "ring-2 ring-blue-400")}>
            {picking === x.id ? tr("vybírám…") : tr("Připojit jinam")}
          </button>
          <button type="button" data-orphan-delete={x.ref} onClick={() => onDelete(x.id)} className="min-h-[28px] rounded border border-red-300 px-2 text-[11.5px] hover:bg-red-100">
            {tr("Smazat")}
          </button>
        </span>
      ))}
    </div>
  );
}
