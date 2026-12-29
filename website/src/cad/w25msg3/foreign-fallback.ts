/**
 * Vlna 25 kolo 11 (stopa msg3, ověření kola 10 M3): úložiště krátkých odkazů zvolené hostitelem (CLI `--share-store <URL>`)
 * neodpovídá nebo zápis odmítne → výchozí `sdílet` dřív vytvořil náhradní DLOUHÝ odkaz na stránku CADu na jiném webu
 * (výchozí https://www.mnastrojarna.cz/cad#s=…), `výkres qr` ho dal do PDF a hlavička J ukázala `link=verified` – zpráva
 * přitom říkala „Odkaz: nevytvořen“. Bez úspěšného uložení do zvoleného úložiště teď žádný odkaz ani QR na cizí web:
 * ✗ `share.store-unavailable` / `share.rejected`, odkaz nevznikne (J `link=none`).
 *
 * Platí jen pro úložiště od hostitele, jehož stránka dlouhého odkazu leží na JINÉM webu (původ URL). Prohlížeč (úložiště
 * i stránka na témž webu), API s výslovnou stránkou / úložištěm a výslovné `sdílet odkazem` / `… nebo odkaz` se nemění.
 */
import { tr } from "../i18n";
import { hostAssets } from "../host-assets";
import { noteBug } from "../w28hlaseni/quiet";

const originOf = (u: string): string | null => {
  try {
    return new URL(u).origin;
  } catch (bug0) {
    noteBug(bug0, "foreign-fallback.originOf");
    return null;
  }
};

/**
 * Web, na který by vedl náhradní dlouhý odkaz, když leží jinde než úložiště zvolené hostitelem; null = náhrada je v pořádku
 * (stejný web, úložiště nezvolil hostitel, volající dal stránku / úložiště výslovně).
 */
export function foreignFallbackSite(q: { base?: string; store?: string | null }): string | null {
  if (q.base !== undefined || q.store !== undefined) return null;
  const h = hostAssets().share;
  if (!h?.store) return null;
  const page = originOf(h.linkPage ?? h.page);
  const store = originOf(h.store);
  return page && store && page !== store ? page : null;
}

/** doplněk textu ✗: proč náhradní dlouhý odkaz nevznikl */
export const foreignFallbackNote = (site: string): string =>
  tr(" – náhradní dlouhý odkaz na {0} se nevytváří (bez uložení do zvoleného úložiště žádný odkaz ani QR na jiný web); zopakuj, až úložiště odpoví, nebo vědomě sdílet odkazem", site);
