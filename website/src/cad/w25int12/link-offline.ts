/**
 * Integrace kola 12 (síťová pojistka brány, nález e2e `cad-cli`): `mncad selftest` přehrává ukázky návodu bez úložiště
 * (`share.store = null`) a mezi nimi je `odkaz ověřit https://mnastrojarna.cz/s#…`. Ověření si úložiště bralo z adresy
 * odkazu (`storeForLink`), takže zkouška sahala na produkční web. Pravidlo: běh s VYPNUTÝM úložištěm odkazů (ukázky
 * selftestu, `--share-store off`, pojistka testů `guardedShareStore`) neověřuje přes síť odkaz mimo tento počítač –
 * odkaz na 127.0.0.1 / localhost (místní `php -S`) a dlouhý odkaz s daty v adrese se ověří dál beze změny.
 */
import { hostAssets } from "../host-assets";
import { noteBug } from "../w28hlaseni/quiet";

const LOOPBACK = /^(127(?:\.\d{1,3}){3}|localhost|\[::1\])$/i;

/** úložiště odkazů je v tomto běhu výslovně vypnuté (hostitel enginu nebo hostitel CLI dal `store: null`) */
export function shareStoreOff(hostShare: { store: string | null } | undefined): boolean {
  if (hostShare) return hostShare.store === null;
  const h = hostAssets().share;
  return !!h && h.store === null;
}

/** adresa odkazu míří mimo tento počítač (http/https a host není loopback); kód bez adresy = výchozí web → také mimo */
export function remoteLink(url: string): boolean {
  const m = /https?:\/\/[^\s/#?]+/i.exec(url);
  if (!m) return !/#s=|[?&#]s=/.test(url); // samotný kód odkazu se otevírá z výchozího (produkčního) úložiště
  try {
    return !LOOPBACK.test(new URL(m[0]).hostname);
  } catch (bug0) {
    noteBug(bug0, "link-offline.remoteLink");
    return true;
  }
}

/** `odkaz ověřit` nesmí jít na síť: vypnuté úložiště + odkaz uložený mimo tento počítač (dlouhý odkaz `#s=` síť nepotřebuje) */
export function verifyOffline(hostShare: { store: string | null } | undefined, url: string): boolean {
  return shareStoreOff(hostShare) && !/[#&]s=/.test(url) && remoteLink(url);
}
