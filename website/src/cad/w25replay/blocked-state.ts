/**
 * Vlna 25 kolo 6 (stopa replay, nález ver5): BLOKOVÁNO trvá, dokud ho agent výslovně nezmění.
 *
 * Dřív `předat blokováno "důvod"` platilo jen pro svůj řádek: další běh (i další `předat` v tomtéž běhu) ukázal
 * J verified=1 open=0 a stav BLOKOVÁNO zmizel. Teď se důvod uloží do zakázky dokumentu (`CadJob.blocked`, nese ho `.mncad`)
 * a platí, dokud agent nenapíše:
 *
 *   předat blokováno "jiný důvod"   – nový důvod (stav dál BLOKOVÁNO)
 *   předat odblokovat               – zrušení (EN `deliver unblock`, DE `übergeben entsperren`) a běžné předání
 *
 * Do té doby: každé předání má stav BLOKOVÁNO s důvodem jako prvním otevřeným bodem a hlavička J má verified=0, open ≥ 1.
 * Nová zakázka (`zakázka začít …`) začíná bez blokace. Na revizi modelu blokace nemá vliv (je v zakázce, ne v modelu).
 */
import { tr } from "../i18n";
import { jobOf, type CadJob } from "../job";
import type { CadDoc } from "../types";

export type JobBlocked = { reason: string; at: string };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const UNBLOCK_W = new Set(["odblokovat", "odblokovano", "odblokováno", "unblock", "unblocked", "entsperren", "entsperrt", "freigeben"].map(fold));

/** slova za `předat` → zda je mezi nimi „odblokovat“ a zbylá slova */
export function splitUnblock(words: readonly string[]): { unblock: boolean; rest: string[] } {
  const rest = words.filter((w) => !UNBLOCK_W.has(fold(w)));
  return { unblock: rest.length < words.length, rest };
}

/** trvalá blokace zakázky dokumentu; null = neblokováno */
export function blockedOf(doc: { job?: unknown } | null | undefined): JobBlocked | null {
  const b = (jobOf(doc) as (CadJob & { blocked?: JobBlocked }) | null)?.blocked;
  return b && typeof b.reason === "string" && b.reason.trim() ? b : null;
}

/** dokument s nastavenou (`reason`) / zrušenou (null) blokací zakázky; bez zakázky beze změny */
export function withBlocked(doc: CadDoc, reason: string | null, at: string): CadDoc {
  const job = jobOf(doc);
  if (!job) return doc;
  const { blocked: _old, ...rest } = job as CadJob & { blocked?: JobBlocked };
  void _old;
  return { ...doc, job: reason ? { ...rest, blocked: { reason: reason.trim(), at } } : rest } as CadDoc;
}

/** pravidlo P hlavičky při trvalé blokaci */
export const blockedRule = (reason: string): string => tr("zakázka je BLOKOVÁNO agentem ({0}): výsledek nepředávej jako hotový; po vyřešení předat odblokovat, jiný důvod předat blokováno \"…\"", reason);
