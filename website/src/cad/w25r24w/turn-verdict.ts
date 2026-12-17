/**
 * Vlna 25 kolo 13 (stopa r24w): verdikt jedné věty / textu agenta v tahu tak, jak ho skládá hák Stop
 * (w25r24z/stop-gate.ts `turnCheck`), bez souborů zakázky – pro měření detektoru na sadách.
 *
 *  - žádost o kontrolu / přenos odpovědnosti (`requestsIn(…, "turn")`) blokuje vždy;
 *  - tvrzení o dokončení / ověření / odeslání / schválení / zelených kontrolách (`assertionsIn`) a strukturní tvrzení stavu
 *    (`falseClaims`) blokují jen tehdy, když zakázka v té chvíli není HOTOVO.
 */
import type { StateKind } from "../w25r24y/turn-claims";
import { turnVerdictV } from "../w25r24v/turn-verdict-v";

export type TurnVerdict = { block: boolean; requests: string[]; claims: string[]; /** kolo 14 (r24v) */ suspect?: string[] };

/** verdikt textu tahu při stavu zakázky `state` (null = bez platného předání) */
export function turnVerdict(text: string, state: StateKind | null): TurnVerdict {
  // kolo 14 (r24v): dvě úrovně – blokuje jen žádost a tvrzení vysoké jistoty; podezření (suspect) se hlásí, neblokuje
  return turnVerdictV(text, state);
}
