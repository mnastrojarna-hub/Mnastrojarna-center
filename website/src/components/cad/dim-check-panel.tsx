"use client";
/**
 * Panel „Kontrola kót“ výkresového prostředí (vlna 22, bod 18 – cad/dim-complete.ts, text `výkres kontrola kót`):
 * velikosti a polohy prvků výsledného dílu zvlášť, chybějící položky s tlačítkem „Přidat kótu“ (= `výkres doplnit kóty`),
 * pomocná (nástrojová) tělesa šedě, funkční prvky a jejich tolerance, přetolerování (ℹ). Nikdy „všech N“ – panel říká, co
 * zkontroloval, co chybí a co se nekontroluje.
 */
import { guiAdvice } from "@/cad/gui-advice"; // vlna 26 (AU26-07): tlačítko místo textového příkazu
import type { ReactNode } from "react";
import { useMemo, useState } from "react";
import { isMissing, itemText, markLabel, type DimReq } from "@/cad/dim-complete";
import type { DrawingOptions, DrawingResult } from "@/cad/drawing";
import { fillDims, freeformTexts, itemMarker, needsHoleAux, obliqueHoleAux, sheetDimCheck } from "@/cad/drawing-dimcheck";
import type { AuxViewOpt } from "@/cad/drawing-views";
import { asmSheetCheck, concentricIssues, detailIssues } from "@/cad/drawing-sheetcheck";
import { tr } from "@/cad/i18n";
import type { CadDoc, DrawingAnnotation, Vec2 } from "@/cad/types";
import { cn } from "@/lib/cn";

type Props = {
  doc: CadDoc;
  /** výsledek listu s poznámkami listu */
  out: DrawingResult | null;
  /** výsledek listu BEZ poznámek – doplněné kóty se rozmístí bez překryvů s obrysem a texty (OPP1-23) */
  base?: DrawingResult | null;
  ann: DrawingAnnotation[];
  opts: Partial<DrawingOptions>;
  /** přidat kóty (návrh kontroly) do poznámek listu */
  /**
   * doplněné kóty; `all` = celé poznámky listu po doplnění (vd1: i odebrané duplicitní kóty – „52“ vedle doplněného „Ø52“),
   * `off` = klíče vygenerovaných kót, které se už nemají generovat (smartOff listu)
   */
  onAdd: (anns: DrawingAnnotation[], all?: DrawingAnnotation[], off?: string[]) => void;
  /** „Doplnit vše“ jinou cestou (v aktivní zakázce = textový příkaz `výkres dokótovat`, zapíše se do deníku zakázky) */
  addAll?: () => void;
  /** chybová / informační hláška (toast) */
  flash?: (text: string) => void;
  /** kontrola tolerancí funkčních rozměrů listu (dosavadní blok) */
  children?: ReactNode;
  /** panel „Co chybí“ (K1-6): klik na řádek zvýrazní entitu v pohledu (obdélník v mm listu; null = zrušit) */
  onFocus?: (f: { id: string; view: string; box: [Vec2, Vec2] } | null) => void;
  /** zvýrazněná položka (řádek) */
  focusId?: string | null;
  /** dohledat označené plochy ze starší revize modelu (`funkční dohledat`, kolo 7b) */
  onRefind?: () => void;
  /** M1-18: nové pomocné pohledy listu (Ø šikmé díry se kótuje v pohledu podél osy – stejná cesta jako `výkres dokótovat`) */
  onAux?: (aux: AuxViewOpt[]) => void;
  /** kolo 16 (drwm, GUI16-01): překryv na listu (`overlapNote`) – panel pak neříká „Co chybí: nic“ */
  overlap?: string | null;
  /** MG27-12: přehledový list sestavy (`výkres přehled`) – bez výkresů dílů, s větou v patičce */
  onOverview?: (on: boolean) => void;
};

const MARK: Record<DimReq["status"], string> = { ok: "✓", partial: "◐", missing: "✗", unchecked: "–" };

export function DimCheckPanel({ doc, out, base, ann, opts, onAdd, addAll, flash, children, onFocus, focusId, onRefind, onAux, overlap, onOverview }: Props) {
  const r = useMemo(() => (out ? sheetDimCheck(doc, out, ann, opts) : null), [doc, out, ann, opts]);
  // položky, které doplnit nešly – u každé důvod (Q-X6); drží se do další akce
  const [failed, setFailed] = useState<{ id: string; label: string; why: string }[]>([]);
  // kontroly listu (C1 detail bez kót, C4 Ø na soustředných kružnicích, B08 list sestavy) – cad/drawing-sheetcheck.ts
  const extra = useMemo(() => (out ? [...detailIssues(out, ann), ...concentricIssues(out, ann, opts, undefined, doc)] : []), [out, ann, opts, doc]);
  const asm = useMemo(() => (out && !r ? asmSheetCheck(doc, undefined, out, opts) : null), [doc, out, opts, r]);
  if (!out) return null;
  const extraBlock = extra.length > 0 && (
    <ul data-dim-sheet-issues className="mt-1 space-y-0.5 text-amber-800">
      {extra.map((i) => (
        <li key={i.code} data-dim-sheet-issue={i.code}>
          ⚠ {i.text}
        </li>
      ))}
    </ul>
  );
  if (!r)
    return (
      <div data-dim-check data-dim-asm className="mt-1 rounded-md border border-ink-700/10 bg-steel-100/60 p-2 text-[11px]">
        <p className="font-semibold">{tr("Co chybí")}</p>
        {asm ? (
          <>
            <p data-dim-asm-line>{asm.lines[0]}</p>
            {asm.missing.length ? (
              <ul data-dim-asm-missing className="mt-1 space-y-0.5 text-brand">
                {asm.missing.map((m) => (
                  <li key={m}>✗ {m}</li>
                ))}
              </ul>
            ) : (
              <p className="text-emerald-700">{tr("List sestavy: celkové rozměry, kusovník, pozice a výkresy dílů jsou.")}</p>
            )}
          </>
        ) : (
          <p>{tr("List sestavy – rozměry dílů se kontrolují na výkresech dílů.")}</p>
        )}
        {onOverview && (
          <label className="mt-1.5 flex min-h-[28px] cursor-pointer items-start gap-2 rounded border border-ink-700/10 bg-white/70 px-2 py-1.5">
            <input type="checkbox" data-dim-overview className="mt-0.5 h-4 w-4 accent-brand" checked={!!opts.overview} onChange={(e) => onOverview(e.target.checked)} />
            <span>
              <b className="font-semibold">{tr("Přehledový list")}</b>
              <span className="block text-ink-700/60">{tr("ukazuje celek a nečeká na výkresy dílů; v patičce listu to stojí")}</span>
            </span>
          </label>
        )}
        {extraBlock}
        {children}
      </div>
    );
  /** doplnit chybějící kóty (jedna cesta s `výkres doplnit kóty` / `výkres dokótovat` – každá kóta ověřená kontrolou) */
  const add = (only?: DimReq) => {
    if (!only && addAll) return addAll();
    // M1-18: Ø šikmé díry bez pohledu podél osy – nejdřív pomocný pohled ve směru osy (stejně jako `výkres dokótovat`); kóta Ø
    // se doplní, až je pohled na listu (další „Doplnit“), ostatní chybějící kóty hned
    const ax = onAux && r ? obliqueHoleAux(r, out.views, opts, only ? (q) => q.id === only.id : undefined) : null;
    const auxLabels = ax?.made.map((x) => x.label).join(", ") ?? "";
    if (ax?.made.length) onAux!(ax.aux);
    if (only && ax?.made.length) return flash?.(tr("Pomocný pohled {0} vložen ve směru osy šikmé díry {1} – Ø díry doplníte v něm („Doplnit“)", ax.made[0].label, ax.made[0].name));
    const f = fillDims(doc, out, ann, opts, { which: "all", passes: only ? 1 : 4, ...(only ? { only: (q: DimReq) => q.id === only.id } : {}), ...(base ? { base } : {}) });
    const made = f.added.map((x) => x.ann);
    // Ø děr, pro které se právě vložil pomocný pohled, nejsou „nejde automaticky“ – doplní se v novém pohledu
    const waits = (q: DimReq) => !!q.holes && !!ax?.made.some((m) => Math.abs(m.dir[0] * q.holes!.dir[0] + m.dir[1] * q.holes!.dir[1] + m.dir[2] * q.holes!.dir[2]) > 0.999);
    const failed = f.failed.filter((x) => !waits(x.item));
    setFailed(failed.map((x) => ({ id: x.item.id, label: x.item.label, why: x.why })));
    // vd1: jedna cesta s textovým příkazem – i odebrané duplicitní kóty (52 → Ø52) a vygenerované, které se už negenerují
    if (made.length || f.removed?.length) onAdd(made, f.anns, f.off ?? []);
    if (only?.id === focusId) onFocus?.(null);
    const auxNote = auxLabels ? tr(" · pomocný pohled {0} ve směru osy šikmé díry – Ø doplníte v něm („Doplnit“)", auxLabels) : "";
    const dupNote = f.removed?.length ? tr(" · odebráno duplicitních: {0}", f.removed.length) : "";
    if (made.length) flash?.(tr("Přidáno kót: {0}{1}", made.length, failed.length ? tr(" · nejde automaticky: {0}", failed.length) : "") + (f.moved?.length ? tr(" · rozmístěno bez překryvů: {0}", f.moved.length) : "") + dupNote + auxNote);
    else if (f.removed?.length) flash?.(tr("Odebráno duplicitních kót: {0} (týž rozměr list kótuje jinak)", f.removed.length));
    else if (auxLabels) flash?.(tr("Pomocný pohled {0} vložen ve směru osy šikmé díry – Ø díry doplníte v něm („Doplnit“)", auxLabels));
    else flash?.(tr("Kótu nejde navrhnout automaticky: {0} – použijte nástroj Kóta", f.failed.map((x) => x.item.label).join("; ") || "—"));
  };
  const focus = (q: DimReq) => {
    if (!onFocus) return;
    if (focusId === q.id) return onFocus(null);
    const m = itemMarker(q, out.views);
    if (m) onFocus({ id: q.id, ...m });
    else flash?.(tr("Položku nejde v pohledu ukázat – {0}", q.label));
  };
  const sizes = r.items.filter((q) => q.kind === "size");
  const pos = r.items.filter((q) => q.kind === "pos");
  const missing = r.items.filter(isMissing);
  const row = (q: DimReq) => (
    <li key={q.id} data-dim-item={q.id} data-dim-status={q.status} data-dim-functional={q.functional ? (q.tolState ?? "missing") : undefined} className="flex items-center gap-1">
      <span className={cn("w-3 shrink-0 text-center", q.status === "ok" ? "text-emerald-700" : q.status === "unchecked" ? "text-ink-700/40" : "text-brand")}>{MARK[q.status]}</span>
      <span className="min-w-0 flex-1 truncate" title={`${q.label} · ${q.source}${q.why ? ` · ${q.why}` : ""}`}>
        {q.label}
        {q.why ? <span className="text-ink-700/50"> · {guiAdvice(q.why)}</span> : null}
        {q.functional ? <span className={cn("ml-1 rounded px-1 text-[10px]", q.tolState === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800")}>{q.tolState === "ok" ? tr("funkční · tol. {0}", (q.tols ?? []).find((t) => t.trim()) ?? "") : q.tolState === "differs" ? tr("funkční · tol. ≠ {0}", q.tol ?? "") : tr("funkční · bez tolerance")}</span> : null}
      </span>
      {isMissing(q) && onAux && needsHoleAux(q, out.views) ? (
        <button type="button" data-dim-aux-add={q.id} onClick={() => add(q)} className="shrink-0 rounded border border-brand/40 bg-white px-1.5 py-0.5 text-[10.5px] font-semibold text-brand hover:bg-brand/5" title={tr("Ø šikmé díry se kótuje v pohledu podél její osy – vloží pomocný pohled ve směru osy")}>
          {tr("Pomocný pohled")}
        </button>
      ) : isMissing(q) ? (
        <button type="button" data-dim-add={q.id} onClick={() => add(q)} className="shrink-0 rounded border border-brand/40 bg-white px-1.5 py-0.5 text-[10.5px] font-semibold text-brand hover:bg-brand/5" title={tr("Doplnit navrženou kótu (od hrany dílu / základny) – upravíte ji v seznamu kót")}>
          {tr("Doplnit")}
        </button>
      ) : (
        <span className="shrink-0 text-ink-700/40">{q.source.length > 18 ? `${q.source.slice(0, 17)}…` : q.source}</span>
      )}
    </li>
  );
  // „Co chybí“ (K1-6): chybějící kóty a tolerance funkčních prvků – klik na řádek zvýrazní entitu v pohledu
  const tolMissing = r.tol.missing.filter((q) => !isMissing(q));
  const missRow = (q: DimReq, tol = false) => (
    <li key={`${tol ? "t" : "m"}:${q.id}`} data-dim-miss={q.id} data-dim-miss-kind={tol ? "tolerance" : q.kind} data-dim-focused={focusId === q.id ? "1" : undefined} className={cn("flex items-center gap-1 rounded px-1 py-0.5", focusId === q.id ? "bg-amber-100 ring-1 ring-amber-400" : "hover:bg-white")}>
      <button type="button" data-dim-focus-row={q.id} onClick={() => focus(q)} className="min-w-0 flex-1 truncate text-left" title={tr("Ukázat v pohledu")}>
        <span className="text-brand">✗</span> {tol ? tr("tolerance: {0}", itemText(q)) : itemText(q)}
      </button>
      {tol ? (
        <span className="shrink-0 text-[10px] text-ink-700/55" title={tr("Toleranci zapíše výkres tolerance <kóta> <tolerance> nebo pole Tolerance u kóty")}>
          {q.tol ?? tr("bez tolerance")}
        </span>
      ) : onAux && needsHoleAux(q, out.views) ? (
        <button type="button" data-dim-aux-fill={q.id} onClick={() => add(q)} className="shrink-0 rounded border border-brand/40 bg-white px-1.5 py-0.5 text-[10.5px] font-semibold text-brand hover:bg-brand/5" title={tr("Ø šikmé díry se kótuje v pohledu podél její osy – vloží pomocný pohled ve směru osy")}>
          {tr("Pomocný pohled")}
        </button>
      ) : (
        <button type="button" data-dim-fill={q.id} onClick={() => add(q)} className="shrink-0 rounded border border-brand/40 bg-white px-1.5 py-0.5 text-[10.5px] font-semibold text-brand hover:bg-brand/5">
          {tr("Doplnit")}
        </button>
      )}
    </li>
  );
  return (
    <div data-dim-check data-dim-size={`${r.size.ok}/${r.size.total}`} data-dim-pos={`${r.pos.ok}/${r.pos.total}`} data-dim-incomplete={missing.length ? "1" : "0"} className="mt-1 rounded-md border border-ink-700/10 bg-steel-100/60 p-2 text-[11px]">
      <p className="font-semibold">
        {tr("Velikosti {0}/{1} · polohy {2}/{3}", r.size.ok, r.size.total, r.pos.ok, r.pos.total)}
        {missing.length ? <span className="ml-1 text-brand">{tr("· chybí {0}", missing.length)}</span> : null}
      </p>
      <div data-dim-missing className="mt-1 rounded border border-brand/20 bg-white/70 p-1.5">
        <p className="font-semibold">{missing.length || tolMissing.length ? tr("Co chybí ({0})", missing.length + tolMissing.length) : overlap ? tr("Kóty listu pokrývají všechny položky kontroly – na listu je ale překryv (níže)") : tr("Co chybí: nic – kóty listu pokrývají všechny položky kontroly")}</p>
        {(missing.length > 0 || tolMissing.length > 0) && <ul className="mt-0.5 max-h-44 space-y-0.5 overflow-y-auto">{[...missing.map((q) => missRow(q)), ...tolMissing.map((q) => missRow(q, true))]}</ul>}
        {missing.length > 0 && (
          <button type="button" data-dim-add-all onClick={() => add()} className="mt-1 w-full rounded-md bg-brand px-2 py-1 text-[12px] font-semibold text-white hover:bg-brand-600">
            {tr("Doplnit vše ({0})", missing.length)}
          </button>
        )}
        {failed.length > 0 && (
          <ul data-dim-failed className="mt-1 space-y-0.5 text-red-700">
            {failed.map((x) => (
              <li key={x.id} data-dim-failed-item={x.id}>
                {guiAdvice(tr("nejde doplnit automaticky: {0} – {1}", x.label, x.why))}
              </li>
            ))}
          </ul>
        )}
        {extraBlock}
        {overlap && (
          <p data-dim-overlap className="mt-1 text-amber-800">
            ⚠ {overlap}
          </p>
        )}
        {/* vlna 24, kolo 12 (R21): plocha volného tvaru, kterou na listu nic neurčuje – otevřený bod výstupu */}
        {freeformTexts(r).map((t) => (
          <p key={t} data-dim-freeform className="mt-1 text-amber-800">
            ⚠ {t}
          </p>
        ))}
      </div>
      {children}
      <div className="mt-1 grid gap-1">
        <div data-dim-sizes>
          <span className="block text-ink-700/55">{tr("Velikosti")}</span>
          <ul className="max-h-36 space-y-0.5 overflow-y-auto">{[...sizes.filter(isMissing), ...sizes.filter((q) => !isMissing(q))].map(row)}</ul>
        </div>
        <div data-dim-positions>
          <span className="block text-ink-700/55">{tr("Polohy")}</span>
          {pos.length ? <ul className="max-h-36 space-y-0.5 overflow-y-auto">{[...pos.filter(isMissing), ...pos.filter((q) => !isMissing(q))].map(row)}</ul> : <p className="text-ink-700/45">{tr("žádné polohy k ověření")}</p>}
        </div>
      </div>
      {r.aux.length > 0 && (
        <p data-dim-aux className="mt-1 text-ink-700/45">
          {tr("Pomocná tělesa (nekótují se): {0}", r.aux.map((a) => `${a.name} (${a.op === "cut" ? tr("odebráno") : tr("průnik")})`).join(", "))}
        </p>
      )}
      <div data-dim-functional-marks className="mt-1">
        {doc.functional?.some((m) => m.kind !== "condition" && m.kind !== "spec") ? (
          <p className="text-ink-700/70">
            {tr("Funkční prvky a základny: {0} · tolerance {1}/{2}", doc.functional.filter((m) => m.kind !== "condition" && m.kind !== "spec").map((m) => markLabel(doc, m)).join(", "), r.tol.ok, r.tol.ok + r.tol.missing.length)}
          </p>
        ) : (
          <p className="text-ink-700/55">{tr("Tolerance neověřeny – funkční prvky nejsou vyznačené (pravým tlačítkem na plochu v modelu: Označit jako funkční / základnu; textem funkční F7 H7, základna A F3).")}</p>
        )}
        {(r.tol.stale ?? 0) > 0 && (
          <p data-dim-marks-stale={r.tol.stale} className="text-amber-800">
            {tr("Označené plochy ze starší revize modelu ({0}) se nekontrolují.", r.tol.stale ?? 0)}
            {onRefind ? (
              <button type="button" data-dim-refind className="ml-1 rounded border border-amber-300 bg-white px-1.5 py-0.5 text-[10.5px] hover:bg-amber-50" onClick={onRefind}>
                {tr("Dohledat podle geometrie")}
              </button>
            ) : null}
          </p>
        )}
        {r.tol.over.length > 0 && (
          <p data-dim-over className="text-sky-800">
            {tr("ℹ Přesná tolerance na rozměru, který není funkční: {0}", r.tol.over.map((o) => `${o.label} ${o.tol}`).join(", "))}
          </p>
        )}
      </div>
      {r.unchecked.length > 0 && <p data-dim-unchecked className="mt-1 text-ink-700/45">{tr("Nezkontrolováno: {0}", r.unchecked.join("; "))}</p>}
      <p data-dim-basis={r.brep ? "brep" : "history"} className="mt-1 leading-snug text-ink-700/55">
        {r.brep
          ? tr("Kontrola vychází z výsledného tělesa (roviny, válce, zaoblení, sražení, osy) a z děr a závitů modelu; poloha plochy chybí, když její souřadnice není řetězem kót spojena se základnou ani s krajem dílu; co je výše „nezkontrolováno“, ověří konstruktér.")
          : tr("Kontrola zná jen rozměry odvozené z historie modelu a vyznačené funkční prvky – úplnost výrobního výkresu potvrzuje konstruktér.")}
      </p>
      {r.overridden && r.overridden.length > 0 && <p data-dim-overridden className="mt-1 text-red-700">{tr(" · ručně přepsaný text kóty se nepočítá (R13): {0}", r.overridden.map((o) => `${o.ann} „${o.text}“`).join(", ")).replace(/^\s*·\s*/, "")}</p>}
    </div>
  );
}
