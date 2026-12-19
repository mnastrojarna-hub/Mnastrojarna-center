/**
 * Vlna 25 kolo 17a (stopa zbytky, bod 1 – ověření kola 15 kap. 5): přísný režim nesmí záviset na pořadí řádků.
 *
 * Nález: `výkres tolerance a4 H7` · `materiál TZM` · `kóta a4 doplní zákazník poloha` (TXM, a stejně TZXM, TXZM, ZTXM,
 * STXM) zastavil přísný běh na ⚠ `drawing.dim-untoleranced-functional` (R9c), kdežto TMX a další pořadí prošla jako
 * K POTVRZENÍ. Příčina: blok úprav listu (w25msg4/open-point.ts, pravidlo 3) uzavřel řádek `materiál` (mění model) – list
 * se v přísném režimu posoudil MEZI T a M, kdy R9c ještě nemá „?“ (R23); po řádku M je týž bod jen ℹ (K POTVRZENÍ).
 *
 * Pravidlo: nález listu, který skript sám může ještě převést na otevřený bod k potvrzení (R9c bez „?“ – rada sama vede
 * na „kóta aN doplní zákazník“, nebo ho vyřeší pozdější `výkres tolerance …`), se v přísném běhu NEPOSUZUJE uprostřed
 * skriptu, pokud některý POZDĚJŠÍ řádek list ještě upravuje (`výkres …`, `kóta aN …`). Posoudí ho až další blok listu
 * nebo konec běhu (DrawingTracker.finish – konečný stav listu, stejný pro každé pořadí). Zůstane-li ⚠ i v konečném stavu,
 * přísný běh zastaví (chyba agenta); stane-li se z něj „?“, je to otevřený bod a běh nezastaví – nezávisle na pořadí.
 * Ostatní nálezy listu (překryvy, chybějící kóty, ✗) zastaví hned jako dřív.
 */
import type { AgentOp } from "../agent";
import type { SheetIssue } from "../engine/sheet-eval";
import { sheetDimOp } from "../w25msg4/open-point";

/** ⚠ kódy listu, které pozdější řádek skriptu může převést na otevřený bod k potvrzení („?“ R23) nebo vyřešit */
export const DEFERRABLE_SHEET_CODES: ReadonlySet<string> = new Set(["drawing.dim-untoleranced-functional"]);

/** řádek mění list výkresu (příkaz `výkres …` mimo přepnutí listu, nebo `kóta aN …` – zdroj / „?“) */
export function sheetEditOp(op: AgentOp): boolean {
  return (op.k === "drawingCmd" && op.cmd.k !== "sheet") || sheetDimOp(op);
}

/** po řádku `line` skript list ještě upravuje → odložitelné nálezy listu posoudí pozdější blok / konec běhu */
export function laterSheetEdit(ops: readonly AgentOp[], line: number): boolean {
  return ops.some((op) => op.line > line && sheetEditOp(op));
}

/** nález listu se v tomto bloku neposoudí (odloží se) – jen ⚠ odložitelného kódu, nikdy ✗ */
export function deferredSheetIssue(x: Pick<SheetIssue, "code" | "level">): boolean {
  return DEFERRABLE_SHEET_CODES.has(x.code) && x.level !== "error";
}
