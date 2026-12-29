/**
 * Vlna 25 kolo 6 (stopa replay, nález cizí T03/8): `odkaz ověřit` ověřuje odkaz jako PŘÍJEMCE celý – nejen obsah v úložišti
 * (stažení + dešifrování, share-verify.ts), ale i stránku, kterou příjemce otevře (`<web>/s#KÓD`, `<web>/cad#q=…`).
 * Dřív `--share-store http://127.0.0.1:8099/cad/share/` dalo odkaz `http://127.0.0.1:8099/s#KÓD`, stránka `/s` na tom
 * serveru neexistovala (404), a ověření přesto hlásilo ✓.
 *
 * Kontrola: GET adresy odkazu bez části za `#` (přesměrování se sledují); odpověď mimo 2xx nebo síťová chyba = odkaz
 * se u příjemce neotevře → ✗ share.link-broken. Jen pro odkazy na vlastní úložiště webu (kód / `#q=`) s absolutní adresou
 * http(s). V prohlížeči se stránka cizího webu nekontroluje (CORS by dal falešné ✗) – jen stránka téhož webu.
 */
import { tr } from "../i18n";
import { noteBug } from "../w28hlaseni/quiet";

export type PageCheck = { ok: true } | { ok: false; status: number | null; text: string };

export async function checkLinkPage(url: string, o: { fetchFn?: typeof fetch } = {}): Promise<PageCheck | null> {
  const m = /^(https?:\/\/[^\s#]+)#/i.exec(url.trim());
  if (!m) return null;
  let page: URL;
  try {
    page = new URL(m[1]);
  } catch (bug0) {
    noteBug(bug0, "link-page.checkLinkPage");
    return null;
  }
  const loc = (globalThis as { location?: { origin?: string } }).location;
  if (typeof window !== "undefined" && loc?.origin && loc.origin !== page.origin) return null;
  const f = o.fetchFn ?? fetch;
  try {
    const res = await f(page.href, { method: "GET", redirect: "follow", cache: "no-store" });
    if (res.ok) return { ok: true };
    // vlna 25 kolo 7 (qr): místní zkušební server bez stránky /s – návod, jak ji dodat (public/cad/share/router.php)
    const local = /^(127\.\d+\.\d+\.\d+|localhost|\[::1\])$/i.test(page.hostname) ? tr(" · místní server: spusť ho se směrovačem úložiště – php -S {0} -t <web> <web>/cad/share/router.php (obslouží stránku /s)", page.host) : "";
    return { ok: false, status: res.status, text: tr("stránka odkazu {0} vrací HTTP {1} – příjemce odkaz neotevře (obsah v úložišti je v pořádku); sdílej se základem webu, který stránku /s má (--share-store …/cad/share/ téhož webu)", page.href, res.status) + local };
  } catch (e) {
    return { ok: false, status: null, text: tr("stránka odkazu {0} není dostupná ({1}) – příjemce odkaz neotevře", page.href, (e as Error).message) };
  }
}
