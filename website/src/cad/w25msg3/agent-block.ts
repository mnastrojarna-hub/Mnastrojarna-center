/**
 * Vlna 25 kolo 11 (stopa msg3, cizí agent Z4): `předat blokováno "důvod"` pod `--strict` dřív skončilo STOP (⚠
 * handover.blocked), relace zůstala ve stavu před během (sdílení, QR ani blokace se do ní nezapsaly), ale `predani.txt`
 * s odkazem vznikla – zpráva neodpovídala relaci. Výslovné BLOKOVÁNO agentem (i trvalé BLOKOVÁNO zakázky z dřívějšího
 * `předat blokováno`) je legitimní konec práce: ⚠ handover.blocked nese značku `agentBlocked` a přísný režim na něm
 * nestaví (jako na K POTVRZENÍ `handover.pending`). Stav zůstává BLOKOVÁNO, ⚠ zůstává v protokolu i ve zprávě.
 *
 * Každý jiný STOP po `předat` (přísný režim na skutečném ⚠ / ✗) relaci nemění – zpráva to pak řekne výslovně
 * (w25msg3/stop-truth.ts) a odkaz z běhu nepředá.
 */
import type { Entry } from "../engine/protocol-types";

/** data ⚠ handover.blocked při BLOKOVÁNO agentem */
export const AGENT_BLOCK_DATA = { agentBlocked: true } as const;

/** záznam = BLOKOVÁNO agentem (výslovné rozhodnutí, ne chyba) – přísný režim na něm nezastaví */
export function agentBlockEntry(e: Pick<Entry, "code" | "data">): boolean {
  return e.code === "handover.blocked" && !!e.data && typeof e.data === "object" && (e.data as { agentBlocked?: unknown }).agentBlocked === true;
}
