/**
 * Vlna 25 kolo 4 (stopa ux, nález cizího agenta T02 – R23 × R8 / R21): výstup výkresu, jehož JEDINÝM otevřeným bodem jsou
 * kóty k potvrzení (R23: „?“ = odhad / dodá zákazník), je ve stavu K POTVRZENÍ – to je správný a očekávaný výsledek
 * agenta, který kótu poctivě označil. Hlásí se ℹ `drawing.output-confirm` (soubor dál nese razítko PRACOVNÍ, HOTOVO to
 * není), ne ⚠ `drawing.output-working` – jinak by přísný režim agenta za správné označení „?“ zastavil (STOP) a předání
 * skončilo BLOKOVÁNO místo K POTVRZENÍ. Jiný otevřený bod vedle R23 = dál ⚠ PRACOVNÍ.
 */
import { tr } from "./i18n";
import type { OutState } from "./drawing-outgate";
import { isHeldPoint } from "./w25verd17/held";
import { isProposalPoint } from "./w26vykres/proposals";

export type OutStateCode = "drawing.output-ready" | "drawing.output-confirm" | "drawing.output-working";

/** začátek textu otevřeného bodu R23 (dim-source.ts dimSourceOpenPoints) v aktuálním jazyce */
function r23Prefix(): string {
  const t = tr("K POTVRZENÍ (R23): {0} kót s „?“ (odhad / dodá zákazník) – výkres není HOTOVO, dokud je zákazník nepotvrdí: {1}", "\u0000", "\u0000");
  return t.split("\u0000")[0];
}

/** všechny otevřené body jsou kóty k potvrzení R23 (a aspoň jeden je) */
export function onlyPendingDims(open: readonly string[]): boolean {
  const p = r23Prefix();
  // více listů: bod může mít předponu „List 1: “
  // kolo 17 (verd, AG17-01): body předání K POTVRZENÍ (A21) – stejně jako kóty „?“
  return open.length > 0 && !!p && open.every((x) => x.startsWith(p) || x.includes(`: ${p}`) || isHeldPoint(x) || isProposalPoint(x));
}

/** kód stavu výstupu výkresu pro protokol (R21 + R23) */
export function outStateCode(s: OutState): OutStateCode {
  if (s.state === "hotovo") return "drawing.output-ready";
  return onlyPendingDims(s.open) ? "drawing.output-confirm" : "drawing.output-working";
}

/** text stavu K POTVRZENÍ pro protokol (u ostatních stavů vrací `fallback` – stateText z drawing-outgate.ts) */
export function outStateLine(s: OutState, fallback: string): string {
  if (outStateCode(s) !== "drawing.output-confirm") return fallback;
  // vlna 26 (V26-05, V26-06): návrh drsnosti a nevyplněné razítko listu z `výkres auto`
  if (s.open.some(isProposalPoint)) return tr("K POTVRZENÍ – otevřené body jsou návrhy MNCADu nebo kóty „?“ (R23), soubor nese razítko PRACOVNÍ: {0}", s.open.join(" "));
  // kolo 17 (verd, AG17-01): body předání K POTVRZENÍ (A21) – doplněný rozměr, materiál, nepřečtená věta zadání
  if (s.open.some(isHeldPoint)) return tr("K POTVRZENÍ – otevřené body jsou body předání K POTVRZENÍ (A21) nebo kóty „?“ (R23), soubor nese razítko PRACOVNÍ: {0}", s.open.join(" "));
  return tr("K POTVRZENÍ – jediné otevřené body jsou kóty „?“ (R23), soubor nese razítko PRACOVNÍ: {0}", s.open.join(" "));
}
