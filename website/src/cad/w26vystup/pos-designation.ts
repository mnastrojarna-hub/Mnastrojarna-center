/**
 * Vlna 26 (noční oprava 24. 12., Q26-04): označení pozice / komponenty sestavy není údaj razítka.
 *
 * Kontrola buněk kusovníku (drawing-notes-rules.ts `bomCellIssue`) hledá v textu označení oceli vzorem `C[1-9]\d{1,2}`
 * (C10, C15, C45 …) a stav hran vzorem sražení (C1, C0,5). Přezdívka komponenty „C1“ nebo název „C10 Deska“ u sestavy
 * s pozicemi C1 … C45 proto dostaly ✗ drawing.note-title-data („obsahuje údaj razítka (hrany / materiál)“) a list sestavy
 * se nevyhodnotil ani neexportoval. Kolo 18 vyřešilo jen „C01“, kolo 19 rozsah „C11–C13“.
 *
 * Pravidlo: přezdívka komponenty je označení (identifikátor) – sama o sobě údajem razítka není; a slovo, které je v TÉŽE
 * sestavě id nebo přezdívkou komponenty, se před kontrolou údajů razítka z ostatních buněk vynechá. Označení materiálu
 * v názvu bez takové komponenty („Deska C45“) zůstává nálezem; sloupce materiál a třída se nemění.
 */

/** označení pozice: 1–3 písmena a 1–4 číslice bez mezer („C1“, „C45“, „K48“, „P12“) */
const DESIGNATION_RE = /^\p{L}{1,3}\d{1,4}$/u;
export const isPosDesignation = (s: string): boolean => DESIGNATION_RE.test(s.trim());
/** celý název dokumentu je jen číslo dílu („C12“, „C16“, „P02“, „C12-1“); tvrdost, drsnost a odstín („HRC58“, „Ra3“, „RAL9005“) ne */
export const isPartCode = (s: string): boolean => /^\p{L}{1,3}\d{1,4}(?:[-_.]\d{1,4})?$/u.test(s.trim()) && !/^(?:HRC|HRA|HRB|HV|HB|HBW|RA|RZ|RAL|IT|N)\d/i.test(s.trim());

/** označení pozic sestavy: id a přezdívky komponent, které mají tvar označení */
export function posDesignations(components: readonly { id?: string; alias?: string }[] | undefined, extra: readonly (string | undefined)[] = []): Set<string> {
  const out = new Set<string>();
  for (const s of [...(components ?? []).flatMap((c) => [c.id, c.alias]), ...extra]) if (s && isPosDesignation(s)) out.add(s.trim());
  return out;
}

/** text bez slov, která jsou označením pozice této sestavy */
export function withoutDesignations(text: string, known: ReadonlySet<string> | undefined): string {
  if (!known?.size) return text;
  return text.replace(/[\p{L}\d]+/gu, (w) => (known.has(w) ? " " : w));
}
