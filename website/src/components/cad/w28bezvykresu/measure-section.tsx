"use client";
/** Měření v okně Bez výkresu (BD28-10): znaky podle legendy, zápis naměřených hodnot, výsledek hned vedle a barvou ve 3D. */
import { useEffect, useMemo, useRef, useState } from "react";
import type { FaceLite } from "@/cad/agent";
import { tr } from "@/cad/i18n";
import type { CadDoc } from "@/cad/types";
import { evalNumText } from "@/cad/w25gui18/num-expr";
import { getNumScope } from "@/cad/w25gui18/num-scope";
import { charsOf, limitsText, nM, passes, verdictOf, type Char } from "@/cad/w28bezvykresu/measure";
import { measFresh, piecesOf, type MeasVal } from "@/cad/w28bezvykresu/measured";

const TAP = "min-h-10 rounded-lg border px-2.5 py-1.5 text-[13px] leading-tight disabled:opacity-40 sm:min-h-8 sm:px-2 sm:py-1 sm:text-[12.5px]";
const CHIP = `${TAP} border-[#cfd6de] bg-white text-[#26303b] hover:bg-[#eef3f8]`;

export function MeasureSection({ doc, faces, sel, busy, exec, onSelect }: { doc: CadDoc; faces: readonly FaceLite[]; sel: readonly number[]; busy: boolean; exec: (cmd: string, good?: string) => Promise<boolean>; onSelect: (faces: number[]) => void }) {
  const chars = useMemo(() => charsOf(doc, faces), [doc, faces]);
  const fresh = measFresh(doc);
  const m = fresh ? doc.mbd!.measured! : undefined;
  const n = piecesOf(m);
  const [piece, setPiece] = useState(0);
  const shown = Math.min(piece, n); // smazaný poslední kus
  const r = verdictOf(chars, m, shown);
  if (!chars.length) return null;
  const old = !!doc.mbd?.measured && !fresh;
  const state = r.bad.length ? "bad" : r.open.length ? "open" : "ok";
  const put = (c: Char, v: MeasVal | null) => exec(`naměřeno ${c.no} ${v === null ? "smazat" : typeof v === "boolean" ? (v ? "ok" : "nok") : nM(v)} kus ${shown + 1}`);
  return (
    <details data-mbd-measure={state} className="rounded border border-[#e3e8ee]">
      <summary className="flex min-h-10 cursor-pointer items-center px-2 font-medium sm:min-h-8">{tr("Měření ({0})", chars.length)}</summary>
      <div className="space-y-2 p-2">
        {old && (
          <div role="alert" className="flex flex-wrap items-center gap-2 rounded bg-amber-50 px-2 py-1.5 leading-snug text-[#7a4b00]">
            <span className="min-w-0 flex-1">{tr("Díl změnil tvar, naměřené hodnoty už k němu nepatří.")}</span>
            <button type="button" data-mbd-measure-clear disabled={busy} onClick={() => void exec("měřicí protokol smazat vše")} className={CHIP}>{tr("Smazat hodnoty")}</button>
          </div>
        )}
        <div className="flex items-center gap-1.5">
          <label className="flex items-center gap-1.5"><span>{tr("Kus")}</span>
            <select data-mbd-measure-piece value={shown} onChange={(e) => setPiece(Number(e.target.value))} className="min-h-10 rounded border border-[#cfd6de] bg-white px-2 sm:min-h-8">
              {Array.from({ length: Math.max(1, n + 1) }, (_, k) => <option key={k} value={k}>{k < n || !n ? k + 1 : tr("{0} (nový)", k + 1)}</option>)}
            </select></label>
          <p role="status" data-mbd-measure-result className={`min-w-0 flex-1 rounded px-2 py-1.5 leading-snug ${state === "bad" ? "bg-brand/10 text-brand-600" : state === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-[#f5f7fa] text-[#5b6776]"}`}>
            {state === "bad" ? tr("Nevyhovuje: {0}", r.bad.map((c) => c.no).join(", ")) : state === "ok" ? tr("Vyhovuje") : tr("Zbývá změřit {0}", r.open.length)}
          </p>
        </div>
        <ul className="space-y-1">
          {chars.map((c) => {
            const v = m?.vals[c.id]?.[shown] ?? null;
            const good = v === null ? null : passes(c, v);
            const on = c.faces.some((f) => sel.includes(f));
            return (
              <li key={c.id} data-mbd-char={c.no} data-mbd-char-state={good === null ? "open" : good ? "ok" : "bad"} className={`flex items-center gap-1.5 rounded border-l-4 px-1.5 py-1 ${good === null ? "border-[#cfd6de]" : good ? "border-emerald-600" : "border-[#d92b2b]"} ${on ? "bg-[#fdf0ef]" : "bg-[#f5f7fa]"}`}>
                <button type="button" onClick={() => onSelect(c.faces)} title={tr("Ukázat plochu v modelu")} className="min-h-10 min-w-0 flex-1 text-left leading-snug sm:min-h-8">
                  <b>{c.no}.</b> {c.what}
                  {!c.go && <span className="block text-[11px] text-[#5b6776]">{limitsText(c)} {c.unit}</span>}
                </button>
                {c.go ? (
                  <span className="flex gap-1" role="group" aria-label={tr("Kalibr {0}", c.no)}>
                    {([true, false] as const).map((x) => (
                      <button key={String(x)} type="button" data-mbd-go={x ? "ok" : "nok"} aria-pressed={v === x} disabled={busy} onClick={() => void put(c, v === x ? null : x)} className={`${CHIP} ${x ? "aria-pressed:border-emerald-600 aria-pressed:bg-emerald-50" : "aria-pressed:border-brand aria-pressed:bg-[#fdf0ef]"}`}>{x ? tr("prošel") : tr("neprošel")}</button>
                    ))}
                  </span>
                ) : (
                  <Value key={`${c.id}-${shown}`} value={typeof v === "number" ? nM(v) : ""} label={tr("Naměřeno {0}: {1}", c.no, c.what)} hint={c.dev ? "0,00" : nM(((c.lo ?? 0) + (c.hi ?? 0)) / 2)} busy={busy} onSave={(s) => (s ? exec(`naměřeno ${c.no} ${s} kus ${shown + 1}`) : v === null ? Promise.resolve(true) : put(c, null))} />
                )}
              </li>
            );
          })}
        </ul>
        <div className="flex flex-wrap gap-1.5">
          {!!m && <button type="button" data-mbd-measure-show aria-pressed={!!m.show} disabled={busy} onClick={() => void exec(m.show ? "měřicí protokol barvy vyp" : "měřicí protokol barvy")} className={`${CHIP} aria-pressed:border-brand aria-pressed:bg-[#fdf0ef]`}>{tr("Výsledek barvou ve 3D")}</button>}
          <button type="button" data-mbd-measure-pdf disabled={busy || old} onClick={() => void exec("měřicí protokol pdf", n ? tr("Měřicí protokol je hotový.") : tr("Prázdný protokol k vyplnění je hotový."))} className={CHIP}>{n ? tr("Protokol PDF") : tr("Prázdný protokol PDF")}</button>
          <button type="button" data-mbd-measure-csv disabled={busy || old} onClick={() => void exec("měřicí protokol csv", tr("Tabulka s měřením je hotová."))} className={CHIP}>{tr("Tabulka (CSV)")}</button>
        </div>
      </div>
    </details>
  );
}

/** políčko hodnoty: zapíše se po Enter nebo opuštění; co program odmítne, zůstane rozepsané k opravě */
function Value({ value, label, hint, busy, onSave }: { value: string; label: string; hint: string; busy: boolean; onSave: (s: string) => Promise<boolean> }) {
  const [t, setT] = useState<string | null>(null);
  const saving = useRef(false);
  useEffect(() => setT(null), [value]);
  const save = async () => {
    if (t === null || saving.current) return;
    const raw = t.trim().replace(/\s*(?:mm|[µμu]m)$/i, "");
    // i výpočet (10+0,008); čemu program nerozumí, odmítne příkaz s vysvětlením
    const n = raw ? evalNumText(raw, getNumScope()) : null;
    const s = n?.ok ? nM(n.value) : raw.replace(/\s+/g, "");
    if (s === value) return setT(null);
    saving.current = true;
    const ok = await onSave(s);
    saving.current = false;
    if (ok) setT(null);
  };
  return <input data-mbd-measure-value inputMode="decimal" aria-label={label} placeholder={hint} value={t ?? value} readOnly={busy} onChange={(e) => setT(e.target.value)} onBlur={() => void save()} onKeyDown={(e) => { if (e.key === "Enter") void save(); }} className="min-h-10 w-20 shrink-0 rounded border border-[#cfd6de] bg-white px-2 py-1 text-right text-[13px] tabular-nums sm:min-h-8" />;
}
