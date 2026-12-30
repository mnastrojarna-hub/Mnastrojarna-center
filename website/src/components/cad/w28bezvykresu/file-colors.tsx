"use client";
/**
 * Barvy ze souboru zákazníka (BD28-07) v okně „Bez výkresu“: u každé barvy je vidět, co pokrývá, a vybere se její význam.
 * Tabulka se zapamatuje pod jménem zákazníka; „Převzít“ z barev udělá údaje u ploch. Vše jde týmiž příkazy jako v konzoli.
 */
import { useMemo, useState } from "react";
import type { FaceLite } from "@/cad/agent";
import { tr } from "@/cad/i18n";
import { loadSettings } from "@/cad/settings";
import type { CadDoc } from "@/cad/types";
import { activeTable, bestTable, colorShapes, fileColors } from "@/cad/w28bezvykresu/foreign";
import { nFaces } from "@/cad/w28bezvykresu/legend";
import { rowLabel } from "@/cad/w28bezvykresu/table";

const TAP = "min-h-10 rounded-lg border border-[#cfd6de] bg-white px-2.5 py-1.5 text-[13px] leading-tight text-[#26303b] hover:bg-[#eef3f8] disabled:opacity-40 sm:min-h-8 sm:px-2 sm:py-1 sm:text-[12.5px]";
const INPUT = "min-h-10 w-full min-w-0 rounded border border-[#cfd6de] bg-white px-2 py-1 text-[13px] sm:min-h-8 sm:text-[12.5px]";
/** nabídka významů od nejběžnějších; jiný se napíše */
const WHENS = ["fit:H7", "fit:hole", "fit:shaft", "tol", "thread", "ra:0.8", "ra:1.6", "seat", "datum", "general"];

type Exec = (cmd: string, good?: string) => Promise<boolean>;
export function FileColors({ doc, faces, busy, exec, onSelect }: { doc: CadDoc; faces: readonly FaceLite[]; busy: boolean; exec: Exec; onSelect: (faces: number[]) => void }) {
  const [other, setOther] = useState<{ color: string; text: string } | null>(null);
  const [name, setName] = useState("");
  const table = activeTable(doc);
  const colors = useMemo(() => fileColors(doc, faces, table), [doc, faces, table]);
  if (!colors.length) return null;
  const saved = loadSettings().customerTables ?? [];
  const best = table ? null : bestTable(colors, saved);
  const known = colors.filter((c) => c.row).length;
  const quoted = (s: string) => `"${s.replace(/["„“”]/g, "")}"`;
  const mean = (color: string, when: string) => exec(`barvy soubor ${color} ${/[\s:]/.test(when) ? quoted(when) : when}`);
  return (
    <section data-mbd-file-colors={colors.length} data-mbd-file-known={known}>
      <h4 className="text-[11px] font-semibold uppercase tracking-wide text-[#5b6776]">{tr("Co znamenají barvy v souboru")}</h4>
      {best && (
        <div className="mt-1 flex flex-wrap items-center gap-2 rounded bg-[#eef3f8] px-2 py-1.5 leading-snug">
          <span className="min-w-0 flex-1">{tr("Barvy odpovídají zákazníkovi „{0}“.", best.table.name)}</span>
          <button type="button" data-mbd-customer-best disabled={busy} onClick={() => void exec(`barvy soubor zákazník ${quoted(best.table.name)}`)} className={`${TAP} font-medium`}>{tr("Použít")}</button>
        </div>
      )}
      <ul className="mt-1 space-y-1">
        {colors.map((c) => (
          <li key={c.color} data-mbd-file-color={c.color} className="flex flex-wrap items-center gap-1.5 rounded border border-[#e3e8ee] px-2 py-1">
            <button type="button" onClick={() => onSelect(c.faces)} title={tr("Ukázat plochy v modelu")} className="flex min-h-10 min-w-0 flex-1 items-center gap-2 text-left leading-snug sm:min-h-8">
              <span aria-hidden className="inline-block h-6 w-6 shrink-0 rounded border border-black/25" style={{ background: c.color }} />
              <span className="min-w-0">{nFaces(c.faces.length)}<span className="block text-[#5b6776]">{colorShapes(c)}</span></span>
            </button>
            <select
              data-mbd-file-when
              aria-label={tr("Význam barvy {0}", c.color)}
              disabled={busy}
              value={c.row?.when ?? ""}
              onChange={(e) => (e.target.value === "?" ? setOther({ color: c.color, text: "" }) : void mean(c.color, e.target.value))}
              className={`${INPUT} !w-36 shrink-0`}
            >
              <option value="" disabled>{tr("význam…")}</option>
              {c.row && !WHENS.includes(c.row.when) && <option value={c.row.when}>{rowLabel(c.row)}</option>}
              {WHENS.map((w) => <option key={w} value={w}>{rowLabel({ when: w })}</option>)}
              <option value="?">{tr("jiný…")}</option>
            </select>
            {other?.color === c.color && (
              <form className="flex w-full gap-1.5" onSubmit={(e) => { e.preventDefault(); void mean(c.color, other.text.trim()).then((ok) => ok && setOther(null)); }}>
                <input data-mbd-file-other autoFocus aria-label={tr("Význam barvy {0}", c.color)} value={other.text} placeholder={tr("např. H8, M8, Ra 0,8, rovinnost")} onChange={(e) => setOther({ ...other, text: e.target.value })} className={INPUT} />
                <button type="submit" disabled={busy || !other.text.trim()} className={TAP}>{tr("Zadat")}</button>
              </form>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-1.5 flex flex-wrap items-end gap-1.5">
        <button type="button" data-mbd-file-take disabled={busy || !known} title={known ? undefined : tr("Napřed vyberte význam barev")} onClick={() => void exec("barvy soubor převzít", tr("Údaje z barev jsou u ploch."))} className={`${TAP} font-medium`}>{tr("Převzít k plochám")}</button>
        {table && known > 0 && (
          <form className="flex min-w-0 flex-1 items-end gap-1.5" onSubmit={(e) => { e.preventDefault(); void exec(`barvy soubor uložit ${quoted(name.trim())}`, tr("Zapamatováno. Příště program zákazníka pozná podle barev.")).then((ok) => ok && setName("")); }}>
            <label className="min-w-0 flex-1"><span className="text-[11px] text-[#5b6776]">{tr("Zapamatovat pro zákazníka")}</span>
              <input data-mbd-customer value={name} placeholder={tr("jméno zákazníka")} onChange={(e) => setName(e.target.value)} className={INPUT} /></label>
            <button type="submit" data-mbd-customer-save disabled={busy || !name.trim()} className={TAP}>{tr("Uložit")}</button>
          </form>
        )}
      </div>
      {!best && saved.length > 0 && (
        <select data-mbd-customer-pick aria-label={tr("Tabulka zákazníka")} disabled={busy} value="" onChange={(e) => void exec(`barvy soubor zákazník ${quoted(e.target.value)}`)} className={`${INPUT} mt-1.5`}>
          <option value="" disabled>{tr("Načíst uloženého zákazníka…")}</option>
          {saved.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
        </select>
      )}
    </section>
  );
}
