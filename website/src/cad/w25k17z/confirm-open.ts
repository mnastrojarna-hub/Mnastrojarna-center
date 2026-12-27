/**
 * Vlna 25 kolo 17a (stopa zbytky, nalezeno testem bodu 1 v EN): stav předání (dim-source.ts handoverState) třídil
 * otevřené body „K POTVRZENÍ …“ podle začátku textu `tr("K POTVRZENÍ")`. V angličtině je to „TO BE CONFIRMED“, ale body
 * A21 („K POTVRZENÍ (A21): …“) mají překlad „TO CONFIRM (A21): …“ → v EN se z otevřeného bodu k potvrzení (doplněno
 * agentem, změna zadání…) stal jiný otevřený bod = BLOKOVÁNO a přísný běh zastavil. Teď se poznávají všechny podoby
 * začátku, jak je dávají šablony klíčů v jazyce běhu, plus česká podoba (text z dřívějšího běhu).
 */
import { tr } from "../i18n";

/** šablony, jejichž text je otevřený bod k potvrzení (začátek před „ (“ / „ –“ / „ ·“ = slovo stavu v jazyce běhu) */
const KEYS = [
  "K POTVRZENÍ",
  "K POTVRZENÍ (A21): zadání nezapsáno – MNCAD nemá s čím porovnat rozměry; zapiš zadání uživatele doslova: zadání \"…\" a předat znovu",
  "K POTVRZENÍ (R23): {0} kót s „?“ (odhad / dodá zákazník) – výkres není HOTOVO, dokud je zákazník nepotvrdí: {1}",
] as const;

const head = (s: string) => s.split(/ \(| –| ·|:/)[0]!.trim();

/** začátky textu otevřeného bodu k potvrzení v jazyce běhu (+ česky) */
export function confirmPrefixes(): string[] {
  return [...new Set(["K POTVRZENÍ", ...KEYS.map((k) => head(tr(k, "{0}", "{1}")))].filter((p) => p.length > 0))];
}

/** otevřený bod je „k potvrzení“ (nedělá z předání BLOKOVÁNO) */
export function isConfirmOpen(text: string): boolean {
  // vlna 27: u dokumentu s více listy má bod před sebou „List „…“: “ – návrh k potvrzení kvůli tomu nesmí předání blokovat
  const [a, b] = tr("List „{0}“", "\u0000").split("\u0000");
  const cut = text.startsWith(a!) ? text.indexOf(`${b}: `, a!.length) : -1;
  const t = cut > 0 ? text.slice(cut + b!.length + 2) : text;
  return confirmPrefixes().some((p) => t.startsWith(p));
}
