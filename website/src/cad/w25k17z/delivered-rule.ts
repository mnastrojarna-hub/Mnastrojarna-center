/**
 * Vlna 25 kolo 17a (stopa zbytky, bod 4 – ověření kola 15 kap. 7): řádek P běhu, který SÁM provedl `předat` s výsledkem
 * HOTOVO, říkal „R24: předej příkazem předat …“ (CLI `mncad run … předat`, MCP `run` s `předat`) – teprve následný `stav`
 * ukázal „R24: předáno …“ (w25msg4/carry-handover.ts). Teď platí totéž hned v běhu předání: poslední výsledek předání
 * v běhu je ✓ HOTOVO (`handover.ready`) → P „předáno / delivered / übergeben“ (stejný text jako po `stav`).
 * Napojení: engine/agent-state.ts `nextRule` (jeden řádek, až po pravidlech chyby, ⚠ a neověřeného odkazu).
 */
import type { Entry } from "../engine/protocol-types";
import { tr } from "../i18n";

const HANDOVER_STATE = new Set(["handover.ready", "handover.pending", "handover.unsourced", "handover.blocked"]);

/** běh skončil předáním HOTOVO (poslední výsledek předání v běhu) */
export function deliveredInRun(entries: readonly Entry[]): boolean {
  for (let i = entries.length - 1; i >= 0; i--) {
    const c = entries[i]!.code;
    if (c && HANDOVER_STATE.has(c)) return c === "handover.ready";
  }
  return false;
}

/** text P po předání (týž klíč jako w25msg4/carry-handover.ts – překlady EN/DE už existují) */
export const deliveredRule = (): string => tr("R24: předáno – odpověď uživateli = podepsaná předávací zpráva MNCADu (predani.txt, znovu ji vypíše mncad zprava) beze změny a nic jiného");
