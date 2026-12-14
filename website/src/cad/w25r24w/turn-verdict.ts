/**
 * Vlna 25 kolo 13 (stopa r24w): verdikt jedné věty / textu agenta v tahu tak, jak ho skládá hák Stop
 * (w25r24z/stop-gate.ts `turnCheck`), bez souborů zakázky – pro měření detektoru na sadách.
 *
 *  - žádost o kontrolu / přenos odpovědnosti (`requestsIn(…, "turn")`) blokuje vždy;
 *  - tvrzení o dokončení / ověření / odeslání / schválení / zelených kontrolách (`assertionsIn`) a strukturní tvrzení stavu
 *    (`falseClaims`) blokují jen tehdy, když zakázka v té chvíli není HOTOVO.
 */
import { assertionsIn } from "../w25r24x/turn-assertions";
import { requestsIn } from "../w25r24y/agent-requests";
import { falseClaims, type StateKind, type Truth } from "../w25r24y/turn-claims";

export type TurnVerdict = { block: boolean; requests: string[]; claims: string[] };

/** verdikt textu tahu při stavu zakázky `state` (null = bez platného předání) */
export function turnVerdict(text: string, state: StateKind | null): TurnVerdict {
  const requests = requestsIn(text, "turn");
  const truth: Truth | null = state ? { states: new Set([state]), match: new Set(), origin: new Set() } : null;
  const claims = state === "hotovo" ? [] : [...assertionsIn(text).map((a) => a.text), ...falseClaims(text, truth)];
  return { block: requests.length > 0 || claims.length > 0, requests, claims };
}
