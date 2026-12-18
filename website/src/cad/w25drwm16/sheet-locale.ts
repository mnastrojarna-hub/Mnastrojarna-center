/**
 * Vlna 25 kolo 16 (stopa drwm, GUI16-04): výkres v jazyce listu. Po přepnutí jazyka CADu zůstaly na existujícím listu
 * české texty „Ø10 skrz“, datum „18. 12. 2026“ a výchozí údaje razítka „Ra 3,2“, „ISO 13715 -0,3“ s desetinnou čárkou,
 * zatímco kóty už měly desetinnou tečku (13.67) – dva oddělovače na jednom listu.
 *
 * Jazyk listu = jazyk, ve kterém se list počítá (cs / en / de, `getLang`). Automaticky generované texty listu ho následují:
 *  - Chytré kóty (popisy děr „skrz / thru / durch“, „ploché dno“) – otisk generování nese jazyk (`smartLangTag`), takže
 *    se po přepnutí přegenerují (úpravy uživatele – tolerance, ruční poloha, „?“ – přenese `mergeSmart` jako u změny modelu);
 *  - datum razítka a revizí (číselné D. M. RRRR – všechny tři jazyky mají pořadí den-měsíc-rok) se vypíše v jazyce listu;
 *  - čísla v obecné drsnosti a stavu hran (výchozí hodnoty z Nastavení firmy „Ra 3,2“, „ISO 13715 -0,3“) dostanou
 *    desetinný oddělovač listu – na listu je jeden oddělovač, stejný jako u kót.
 * Uložená data se nemění (jen výpis listu); datum, které není číselné D. M. RRRR, zůstane, jak je zapsané.
 */
import { cadLocale, getLang } from "../i18n";

/** přípona otisku Chytrých kót: čeština beze změny (dosavadní otisky platí), jinak „#en“ / „#de“ */
export const smartLangTag = (): string => (getLang() === "cs" ? "" : `#${getLang()}`);

/** desetinný oddělovač jazyka listu */
export const sheetDecSep = (): "," | "." => ((1.5).toLocaleString(cadLocale()).includes(",") ? "," : ".");

const DMY = /^\s*(\d{1,2})\s*[./]\s*(\d{1,2})\s*[./]\s*(\d{4})\s*$/;

/** číselné datum (D. M. RRRR, D.M.RRRR, DD/MM/RRRR) ve formátu jazyka listu; jiný text beze změny */
export function sheetDate(s: string | undefined): string | undefined {
  if (s === undefined) return s;
  const m = DMY.exec(s);
  if (!m) return s;
  const d = Number(m[1]);
  const mo = Number(m[2]);
  const y = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (mo < 1 || mo > 12 || dt.getUTCDate() !== d || dt.getUTCMonth() !== mo - 1) return s;
  return dt.toLocaleDateString(cadLocale(), { timeZone: "UTC" });
}

/** desetinná čísla v textu („3,2“, „-0.3“) s oddělovačem jazyka listu */
export function sheetDecimals(s: string): string {
  const sep = sheetDecSep();
  return s.replace(/(\d)[.,](\d)/g, `$1${sep}$2`);
}
