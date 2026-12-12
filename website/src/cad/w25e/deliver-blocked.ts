/**
 * Vlna 25 kolo 5 (stopa job, nález ver4 T03): nativní BLOKOVÁNO s důvodem. Agent, který úlohu v MNCADu dokončit nemůže
 * (MNCAD to neumí, chybí podklad, výpočet MKP mimo rozsah …), dřív neměl jak to říct příkazem – psal „BLOKOVÁNO“ do zprávy
 * `předat "…"` nebo do souboru vedle. Teď:
 *
 *   předat blokováno "důvod"        deliver blocked "reason"        übergeben blockiert "Grund"
 *
 * Předání proběhne celé (protokol, původ, otevřené body), stav je vždy BLOKOVÁNO a důvod je první otevřený bod
 * (hlavička J verified=0). Důvod je povinný; žádná kontrola frází (není to tvrzení o výsledku). Výstupy (pdf step odkaz)
 * jdou dál zapsat – předají se s razítkem stavu.
 */
import { tr } from "../i18n";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const BLOCKED_W = new Set(["blokováno", "blokovano", "blokovat", "blocked", "block", "blockiert", "blockieren"].map(fold));

/** slova za `předat` → zda je mezi nimi „blokováno“ a zbylá slova (výstupy) */
export function splitBlocked(words: readonly string[]): { blocked: boolean; rest: string[] } {
  const rest = words.filter((w) => !BLOCKED_W.has(fold(w)));
  return { blocked: rest.length < words.length, rest };
}

/** chyba: `předat blokováno` bez důvodu */
export const blockedNeedsReason = (): Error => new Error(tr("předat blokováno: chybí důvod v uvozovkách – předat blokováno \"co nejde a proč\""));

/** otevřený bod předání s důvodem agenta (první v seznamu) */
export const blockedOpenPoint = (reason: string): string => tr("BLOKOVÁNO agentem: {0}", reason.trim());
