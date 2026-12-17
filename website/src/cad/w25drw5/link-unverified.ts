/**
 * Vlna 25 kolo 14 (drw5, bod 5 – cizí agent kola 13 T03): `odkaz ověřit` při nedostupném úložišti hlásil ✗
 * `share.link-broken` a J `link=broken`, i když obsah odkazu nikdo nezměnil – šlo jen o neověřitelnost.
 *
 * Rozlišení (zpráva i J stejně):
 *  - **broken** = odkaz se otevřel, ale obsah nesedí / nejde rozšifrovat / chybí / vypršel (✗ `share.link-broken`, J link=broken),
 *  - **unverified** = úložiště se nepodařilo kontaktovat (síť, HTTP 5xx – důvod `network`): ⚠ `share.link-unverified`,
 *    J link=unverified, zpráva „NEOVĚŘEN jako příjemce“; odkaz se nepředává za funkční, ale není označen za poškozený.
 */
import type { Code } from "../engine/codes";

export const LINK_UNVERIFIED: Code = "share.link-unverified";

/** kód neúspěšného ověření odkazu podle důvodu: `network` = neověřeno, ostatní = nefunkční */
export function linkFailCode(reason: string): Code {
  return reason === "network" ? LINK_UNVERIFIED : "share.link-broken";
}
