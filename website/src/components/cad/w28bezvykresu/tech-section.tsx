"use client";
/** Výroba v okně Bez výkresu (BD28-11): čím se plocha obrobí, jak je to náročné a co by stačilo povolit; totéž barvou ve 3D. */
import { useMemo } from "react";
import type { FaceLite } from "@/cad/agent";
import { tr } from "@/cad/i18n";
import type { CadDoc } from "@/cad/types";
import { lookOn } from "@/cad/w28bezvykresu/measured";
import { LEVEL_COLOR, levelName, LEVELS, techLine, techOf } from "@/cad/w28bezvykresu/tech";

export function TechSection({ doc, faces, sel, busy, exec, onSelect }: { doc: CadDoc; faces: readonly FaceLite[]; sel: readonly number[]; busy: boolean; exec: (cmd: string, good?: string) => Promise<boolean>; onSelect: (faces: number[]) => void }) {
  const rows = useMemo(() => techOf(doc, faces), [doc, faces]);
  if (!rows.length) return null;
  const on = lookOn(doc, "cost");
  // co díl zdražuje nejvíc, je nahoře
  const list = [...rows].sort((a, b) => b.level - a.level || Number(a.no) - Number(b.no));
  return (
    <details data-mbd-tech className="rounded border border-[#e3e8ee]">
      <summary className="flex min-h-10 cursor-pointer items-center px-2 font-medium sm:min-h-8">{tr("Výroba a náročnost ({0})", rows.length)}</summary>
      <div className="space-y-2 p-2">
        <p className="leading-snug text-[#5b6776]">{tr("Čím se plocha běžně obrobí. Je to vodítko, postup určí dílna.")}</p>
        <button type="button" data-mbd-tech-show aria-pressed={on} disabled={busy} onClick={() => void exec(on ? "bez výkresu postup barvy vyp" : "bez výkresu postup barvy", on ? undefined : tr("Barvy ve 3D ukazují náročnost výroby."))} className="min-h-10 rounded-lg border border-[#cfd6de] bg-white px-2.5 py-1.5 text-[13px] leading-tight text-[#26303b] hover:bg-[#eef3f8] disabled:opacity-40 aria-pressed:border-brand aria-pressed:bg-[#fdf0ef] sm:min-h-8 sm:px-2 sm:py-1 sm:text-[12.5px]">{tr("Náročnost barvou ve 3D")}</button>
        {on && (
          <ul className="flex flex-wrap gap-x-3 gap-y-1">
            {LEVELS.map((l) => <li key={l} className="flex items-center gap-1"><span aria-hidden className="inline-block h-3 w-3 rounded-sm" style={{ background: LEVEL_COLOR[l] }} />{levelName(l)}</li>)}
          </ul>
        )}
        <ul className="space-y-1">
          {list.map((r) => (
            <li key={r.no}>
              <button type="button" data-mbd-tech-row={r.no} data-level={r.level} onClick={() => onSelect(r.faces)} title={tr("Ukázat plochu v modelu")} style={{ borderLeftColor: LEVEL_COLOR[r.level] }} className={`block min-h-10 w-full rounded border-l-4 px-2 py-1 text-left leading-snug ${r.faces.some((f) => sel.includes(f)) ? "bg-[#fdf0ef]" : "bg-[#f5f7fa] hover:bg-[#eef3f8]"}`}>
                <b>{r.no}.</b> {r.what} – {levelName(r.level)}
                <span className="block text-[11.5px] text-[#44505e]">{techLine(r)}</span>
                {r.easier && <span className="block text-[11.5px] text-[#7a4b00]">{tr("Levnější by bylo {0}, pokud to funkce dovolí.", r.easier)}</span>}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
