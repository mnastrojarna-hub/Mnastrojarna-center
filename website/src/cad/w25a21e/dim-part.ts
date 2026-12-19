/**
 * Vlna 25 kolo 8 (A21 / R23, stopa a21e – cizí agent kola 7, T04): „?“ jen u ČÁSTI kóty. Zadání dává Ø6 H7, ale ne
 * toleranci polohy ⌖ – `kóta aN doplní zákazník` dřív označil „?“ celý průměr („2× Ø6? H7“), jako by chyběl rozměr.
 *
 *   kóta aN doplní zákazník poloha      (tolerance polohy)   → „2× Ø6 H7 ↧10 (poloha?)“
 *   kóta aN doplní zákazník tolerance   (tolerance / uložení)   → „Ø6 H7?“ (bez tolerance „Ø6 ±?“)
 *   EN dim aN customer position|tolerance · DE maß aN kunde lage|toleranz
 *
 * Hodnota (Ø6) zůstává bez otazníku; v tabulce kót k potvrzení stojí, co chybí („tolerance polohy – dodá zákazník“). Značka je slovo v závorce (tr „poloha“), ne ⌖ – písmo PDF ⌖ nemá (zpětné čtení by výstup odmítlo).
 * Stav je dál K POTVRZENÍ (R23) – chybí údaj, nikdy HOTOVO.
 */
import { tr } from "../i18n";
import type { DrawingAnnotation } from "../types";

export type DimPart = "tol" | "pos";
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const POS = new Set(["poloha", "polohu", "polohy", "⌖", "position", "pos", "lage", "positionstoleranz"].map(fold));
const TOL = new Set(["tolerance", "toleranci", "tol", "tol.", "uložení", "ulozeni", "fit", "toleranz", "passung"].map(fold));

/** slova za `doplní zákazník`: [] = celá kóta; „poloha“, „tolerance polohy“ = pos; „tolerance“ = tol; jiné = undefined (chyba) */
export function partOf(words: readonly string[]): DimPart | null | undefined {
  const w = words.map(fold).filter((x) => !["zakaznik", "customer", "kunde"].includes(x));
  if (!w.length) return null;
  if (w.some((x) => POS.has(x)) && w.every((x) => POS.has(x) || TOL.has(x))) return "pos";
  if (w.length === 1 && TOL.has(w[0])) return "tol";
  return undefined;
}

export const partName = (p: DimPart): string => (p === "pos" ? tr("tolerance polohy") : tr("tolerance"));
/** značka chybějící tolerance polohy v textu kóty – slovo, ne ⌖ (vložené písmo PDF znak nemá) */
const posMark = (): string => ` (${tr("poloha")}?)`;
/** značka polohy v kterémkoli jazyce (i starší ⌖) */
const POS_MARK_RE = /\s*\(?(?:⌖|poloha|position|Lage)\?\)?/gu;

const TOL_RE = /([Ø⌀]\s*\d+(?:[.,]\d+)?(?:\s*(?:[A-HJ-NP-Za-hj-np-z]{1,2}\d{1,2}(?:\s*\/\s*[a-z]{1,2}\d{1,2})?|±\s*\d+(?:[.,]\d+)?|[+-]\s*\d+(?:[.,]\d+)?(?:\s*\/\s*[+-]?\s*\d+(?:[.,]\d+)?)?))?)/u;

/** text kóty s „?“ jen u části: pos → „… (poloha?)“, tol → „Ø6 H7?“ / „Ø6 ±?“ */
export function partLabel(text: string, part: DimPart): string {
  const t = text.replace(POS_MARK_RE, "").replace(/\?/g, "").trim();
  if (part === "pos") return `${t}${posMark()}`;
  const m = TOL_RE.exec(t);
  if (!m) return /\d/.test(t) ? `${t} ±?` : `${t}?`;
  const hasTol = m[1].replace(/^[Ø⌀]\s*\d+(?:[.,]\d+)?\s*/u, "") !== "";
  const at = m.index + m[1].length;
  return `${t.slice(0, at)}${hasTol ? "?" : " ±?"}${t.slice(at)}`;
}

/** poznámka s „?“ u části (kóta: přípona, popis díry: první řádek); `on` false = otazník pryč */
/** odstraní jen značky části („ (poloha?)“, „ ±?“) – „?“ celé kóty (markQ) nechá */
export function clearPart(a: DrawingAnnotation): DrawingAnnotation {
  const strip = (t: string) => t.replace(POS_MARK_RE, "").replace(/\s*±\?/g, "");
  if (a.type === "callout") return { ...a, lines: [strip(a.lines[0] ?? ""), ...a.lines.slice(1)] };
  if (a.type === "dim" && a.suffix) {
    const suffix = strip(a.suffix);
    const { suffix: _old, ...rest } = a;
    void _old;
    return (suffix ? { ...rest, suffix } : rest) as DrawingAnnotation;
  }
  return a;
}

export function markPart(a: DrawingAnnotation, part: DimPart, on: boolean): DrawingAnnotation {
  if (a.type === "callout") {
    const l0 = (a.lines[0] ?? "").replace(POS_MARK_RE, "").replace(/\?/g, "");
    return { ...a, lines: [on ? partLabel(l0, part) : l0, ...a.lines.slice(1)] };
  }
  if (a.type === "dim") {
    const s = (a.suffix ?? "").replace(POS_MARK_RE, "").replace(/\s*±\?/g, "").replace(/\?/g, "");
    const add = part === "pos" ? posMark() : a.tolerance ? "?" : " ±?";
    const suffix = on ? `${s}${add}` : s;
    const { suffix: _old, ...rest } = a;
    void _old;
    return (suffix ? { ...rest, suffix } : rest) as DrawingAnnotation;
  }
  return a;
}
