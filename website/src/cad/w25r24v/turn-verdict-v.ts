/**
 * Vlna 25 kolo 14 (stopa r24v): verdikt jedné věty / textu tahu se dvěma úrovněmi (jak ho skládá hák Stop), bez souborů
 * zakázky – pro měření na sadách. `block` = žádost nebo tvrzení vysoké jistoty; `suspect` = věty k nahlášení (neblokují).
 */
import { requestsIn } from "../w25r24y/agent-requests";
import type { StateKind, Truth } from "../w25r24y/turn-claims";
import { structLevels, type TurnVerdictV } from "./turn-levels";
import { assertionLevelsY as assertionLevelsO } from "../w25r24y16/turn-y16"; // kolo 16b (r24y): nad vrstvou kola 15 (w25r24o/turn-o.ts) // kolo 15 (r24x)

export function turnVerdictV(text: string, state: StateKind | null): TurnVerdictV {
  const requests = requestsIn(text, "turn");
  const truth: Truth | null = state ? { states: new Set([state]), match: new Set(), origin: new Set() } : null;
  // kolo 15 (r24x): stejné složení jako hák Stop (w25r24v/turn-check-v.ts) – činnost mimo MNCAD blokuje i na HOTOVO
  const a = assertionLevelsO(text, state === "hotovo");
  const st = structLevels(text, truth);
  const l = { block: [...new Set([...a.block, ...st.block])], suspect: [...new Set([...a.suspect, ...st.suspect])] };
  return { block: requests.length > 0 || l.block.length > 0, requests, claims: l.block, suspect: l.suspect };
}
