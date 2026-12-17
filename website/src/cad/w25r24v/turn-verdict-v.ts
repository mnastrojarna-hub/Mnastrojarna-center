/**
 * Vlna 25 kolo 14 (stopa r24v): verdikt jedné věty / textu tahu se dvěma úrovněmi (jak ho skládá hák Stop), bez souborů
 * zakázky – pro měření na sadách. `block` = žádost nebo tvrzení vysoké jistoty; `suspect` = věty k nahlášení (neblokují).
 */
import { requestsIn } from "../w25r24y/agent-requests";
import type { StateKind, Truth } from "../w25r24y/turn-claims";
import { claimLevels, type TurnVerdictV } from "./turn-levels";

export function turnVerdictV(text: string, state: StateKind | null): TurnVerdictV {
  const requests = requestsIn(text, "turn");
  const truth: Truth | null = state ? { states: new Set([state]), match: new Set(), origin: new Set() } : null;
  const l = claimLevels(text, truth, state === "hotovo");
  return { block: requests.length > 0 || l.block.length > 0, requests, claims: l.block, suspect: l.suspect };
}
