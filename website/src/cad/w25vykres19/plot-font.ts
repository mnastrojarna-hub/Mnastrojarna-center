/**
 * Vlna 25 kolo 19, N19-19 (c): tisk 2D výkresu (`2d tisk`, `export-pdf`) v CLI / `mncad serve` / MCP ztrácel českou
 * diakritiku – zapisovač PDF rozvržení (draft/layout/pdf.ts) bral písmo jen přes `fetch` v prohlížeči, v Node dostal null
 * a tiše přešel na Helveticu bez diakritiky (i v razítku). Teď písmo nejdřív od hostitele enginu (host-assets – CLI má
 * Roboto v balíku) a když písmo opravdu chybí, tisk to řekne (⚠ „písmo Roboto se nenačetlo“) místo tiché náhrady.
 */
import { hostFont } from "../host-assets";
import { tr } from "../i18n";
import { quiet } from "../w28hlaseni/quiet";

/** bajty Roboto od hostitele enginu (CLI), nebo null (prohlížeč – pak `fetch` z webu jako dřív) */
export function hostPdfFontBytes(): Promise<Uint8Array | null> | null {
  const p = hostFont("Roboto-Regular.ttf");
  return p ? p.then((b) => new Uint8Array(b)).catch((bug0) => quiet(bug0, "plot-font.hostPdfFontBytes", null)) : null;
}

/** text, jehož znaky by náhradní Helvetica ztratila (diakritika a znaky mimo Latin-1) */
export const lostInFallback = (s: string): boolean => /[^\u0000-\u007f]/.test(s.normalize("NFC"));

/** varování tisku bez vloženého písma (jen když stránka nějaký takový znak má) */
export function fallbackFontWarning(texts: string[]): string | null {
  const bad = texts.filter(lostInFallback);
  if (!bad.length) return null;
  return tr("⚠ písmo Roboto se nenačetlo – PDF má náhradní písmo bez diakritiky ({0} textů změněno, např. „{1}“); tisk opakujte s dostupným písmem (CLI: složka fonts u mncad.mjs, prohlížeč: připojení k webu)", bad.length, bad[0].slice(0, 40));
}
