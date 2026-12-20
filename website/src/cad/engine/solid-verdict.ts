/**
 * A03 (vlna 25, kolo 2): neplatné konečné těleso dílu je jednoznačný verdikt ✗, ne „OK“ s varováním.
 *
 * Dřív: mimo přísný režim vrátil běh s tělesem `valid=0` hlavičku `MNCAD/1 OK` (err=0, jen ⚠ `feature.warning` nebo
 * `check.invalid`), CLI skončil kódem 0 a automatické hlášení poslalo jen „friction“. Hlavička, kód ukončení, stav
 * příkazu i verdikt tělesa teď souhlasí: řádek D `valid=0` vždy doprovází ✗ `solid.invalid` (kód 1, hlášení „bug“).
 *
 * Kontrola jde z geometrie (DocSummary.valid z BRepCheck – rychlé po stavbě nebo přesné), ne z textu hlášek. Když už
 * protokol pro stejný díl ✗ má (např. `feature.failed` neplatného sjednocení loftu), nová hláška nevznikne – jedna chyba,
 * jeden záznam. Nezkontrolované těleso (`valid=unchecked`) zůstává ℹ/⚠ podle dosavadních pravidel (NEOVĚŘENO, ne ✗).
 */
import type { ReportBuilder } from "./protocol";
import type { DocSummary } from "./protocol-types";
import type { CadDoc } from "../types";
import { importInvalidText, importOnlySources } from "../w25step19/import-invalid";

/** ✗ `solid.invalid` pro díl s neplatným konečným tělesem, pokud ho protokol ještě nemá jako ✗ */
export function reportInvalidSolid(s: DocSummary, rb: ReportBuilder, doc?: CadDoc): void {
  if ((s.kind ?? "part") !== "part" || s.valid !== false) return;
  if (rb.entries.some((e) => e.level === "error" && e.doc === s.name)) return;
  const check = s.validCheck === "exact" ? "exact" : "fast";
  // N19-10: těleso jen z importu – vadu má vstupní soubor, ne prvek stromu (w25step19/import-invalid.ts)
  const files = importOnlySources(doc);
  rb.code("solid.invalid", { doc: s.name, args: [s.name, check], ...(files ? { text: importInvalidText(s.name, check, files), data: { source: "import", files } } : {}) });
}
