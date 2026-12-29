"use client";
/** Okno Tabulka (DD27-11): buňky jako v Excelu, vložení ze schránky, přidat a ubrat řádek a sloupec; nová se pak umístí klikem. */
import { useRef, useState } from "react";
import { tr } from "@/cad/i18n";
import { conditionProblem } from "@/cad/draft/w27vykres2d/cmd-cond";
import { parseTable, tableText } from "@/cad/draft/w27vykres2d/table";
import { cn } from "@/lib/cn";
import { Win2D, WIN_BTN, WIN_OK } from "./win2d";

export type TableKind = "plain" | "conditions" | "inspection";
const START: Record<TableKind, () => string[][]> = {
  plain: () => [[tr("Poz."), tr("Název"), tr("Kusů")], ["1", "", ""], ["2", "", ""], ["3", "", ""]],
  conditions: () => [[tr("Technické podmínky"), tr("Kontrola")], ["", ""], ["", ""], ["", ""]],
  inspection: () => [[tr("Rozměr"), tr("Měřidlo")], ["", ""], ["", ""], ["", ""]],
};
const KINDS: [TableKind, () => string][] = [
  ["plain", () => tr("Tabulka")],
  ["conditions", () => tr("Technické podmínky")],
  ["inspection", () => tr("Kontrolní tabulka")],
];

export function TableWin({ rows, onApply, onClose }: { /** upravovaná tabulka; null = nová */ rows: string[][] | null; onApply: (text: string, kind: TableKind) => void; onClose: () => void }) {
  const [t, setT] = useState<string[][]>(() => rows ?? START.plain());
  const [kind, setKind] = useState<TableKind>("plain");
  const pick = (k: TableKind) => {
    setKind(k);
    setT(START[k]());
  };
  /** údaj, který patří do razítka: důvod hned v okně, vyplněné řádky zůstanou (dřív okno zavřel a řekl to až příkazový řádek) */
  const bad = kind === "conditions" ? t.slice(1).map((r) => r[0]?.trim() && conditionProblem(r[0].trim())).find(Boolean) : null;
  const grid = useRef<HTMLTableElement>(null);
  const cols = t[0]?.length ?? 0;
  const put = (j: number, i: number, v: string) => setT((o) => o.map((r, y) => (y === j ? r.map((c, x) => (x === i ? v : c)) : r)));
  /** blok buněk z Excelu od místa kurzoru; tabulka se podle potřeby zvětší */
  const paste = (j: number, i: number, s: string) =>
    setT((o) => {
      const p = parseTable(s);
      const h = Math.max(o.length, j + p.length);
      const w = Math.max(cols, i + (p[0]?.length ?? 0));
      return Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => p[y - j]?.[x - i] ?? o[y]?.[x] ?? ""));
    });
  const focus = (j: number, i: number) => grid.current?.querySelector<HTMLInputElement>(`[data-cell="${j},${i}"]`)?.focus();
  return (
    <Win2D
      id="table"
      wide
      title={rows ? tr("Upravit tabulku") : tr("Nová tabulka")}
      icon="table2d"
      onClose={onClose}
      footer={
        <>
          <button type="button" className={WIN_BTN} onClick={() => setT([...t, Array(cols).fill("")])} data-table-row>{tr("+ řádek")}</button>
          <button type="button" className={WIN_BTN} disabled={t.length < 2} onClick={() => setT(t.slice(0, -1))}>{tr("− řádek")}</button>
          <button type="button" className={WIN_BTN} onClick={() => setT(t.map((r) => [...r, ""]))} data-table-col>{tr("+ sloupec")}</button>
          <button type="button" className={WIN_BTN} disabled={cols < 2} onClick={() => setT(t.map((r) => r.slice(0, -1)))}>{tr("− sloupec")}</button>
          <button type="button" className={WIN_OK} disabled={!!bad || !t.slice(kind === "plain" ? 0 : 1).some((r) => r.some((c) => c.trim()))} onClick={() => onApply(tableText(kind === "plain" ? t : t.slice(1).filter((r) => r[0]?.trim())), kind)} data-table-ok>
            {rows ? tr("Uložit tabulku") : tr("Umístit do výkresu")}
          </button>
        </>
      }
    >
      {!rows && (
        <div className="mb-2 flex flex-wrap gap-1" role="group" aria-label={tr("Druh tabulky")}>
          {KINDS.map(([k, label]) => (
            <button key={k} type="button" aria-pressed={kind === k} className={cn(WIN_BTN, kind === k && "border-[#c92e26] bg-[#fdf0ef] font-bold")} onClick={() => pick(k)} data-table-kind={k}>{label()}</button>
          ))}
        </div>
      )}
      {kind !== "plain" && <p className="mb-2 text-[13px] text-[#5a5859]">{kind === "conditions" ? tr("Pořadová čísla doplní program. Kontrola je nepovinná.") : tr("Čísla řádků, sloupce Naměřeno a Vyhovuje, číslo výkresu a revizi doplní program. Měřidlo je nepovinné.")}</p>}
      <p className="mb-2 text-[13px] text-[#5a5859]">{tr("Buňky z Excelu vložte přes Ctrl+V. První řádek je záhlaví.")}</p>
      {bad && <p role="alert" className="mb-2 text-[13px] font-semibold text-[#a3221b]" data-table-bad>{bad}</p>}
      <table ref={grid} className="w-full border-collapse">
        <tbody>
          {t.map((r, j) => (
            <tr key={j}>
              {r.map((c, i) => (
                <td key={i} className="border border-[#8a8788] p-0">
                  <input
                    value={c}
                    data-cell={`${j},${i}`}
                    aria-label={tr("Řádek {0}, sloupec {1}", j + 1, i + 1)}
                    onChange={(e) => put(j, i, e.target.value)}
                    onPaste={(e) => {
                      const s = e.clipboardData.getData("text/plain");
                      if (!/[\t\n]/.test(s.trim())) return;
                      e.preventDefault();
                      paste(j, i, s);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        focus(Math.min(t.length - 1, j + 1), i);
                      }
                    }}
                    className={`h-11 w-full min-w-[72px] px-2 text-[16px] outline-none focus:bg-[#fdf0ef] focus:shadow-[inset_0_0_0_2px_#c92e26] sm:h-9 sm:text-[14px] ${j ? "bg-white" : "bg-[#f3f2f2] text-center font-bold"}`}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Win2D>
  );
}
