/**
 * Vlna 25 kolo 18 (stopa pravda, SOUHRA-honest-path – ověření kola 17, H15): ⚠ BĚHU, KTERÉ PŘEDÁNÍ NESHRNUJE, JE OTEVŘENÝ BOD
 * UŽ V `předat`, NE AŽ VE ZPRÁVĚ.
 *
 * Dřív: ⚠ `material.density-assumed` z řádku `materiál …` se do bodů předání nedostal – `předat` řekl HOTOVO a PDF vyšlo jako
 * „HOTOVO pro výrobu“ bez razítka PRACOVNÍ, zatímco zpráva (hlavička J open=1) uvedla K POTVRZENÍ. Teď `předat` vezme
 * tytéž ⚠ běhu, které by zpráva přidala navíc (w25msg/msg-truth.ts extraOpenItems – jeden zdroj), jako body K POTVRZENÍ
 * (A21): předání, PDF (PRACOVNÍ), STEP (R23) i zpráva mají stejný stav. ✗ běhu tu nejsou – ty nesou BLOKOVÁNO / STOP jinde.
 */
import { tr } from "../i18n";
import type { Entry } from "../engine/protocol-types";
import { extraOpenItems } from "../w25msg/msg-truth";

/** body K POTVRZENÍ (A21) za ⚠ běhu, které otevřené body předání `open` nezmiňují */
export function runWarnOpen(entries: readonly Entry[], open: readonly string[]): string[] {
  return extraOpenItems(entries, open)
    .filter((x) => x.startsWith("⚠"))
    .map((x) => tr("K POTVRZENÍ (A21): upozornění běhu, které předání jinak neshrnuje – {0}; vyřeš ho, nebo ho potvrď u uživatele (R23)", x));
}
