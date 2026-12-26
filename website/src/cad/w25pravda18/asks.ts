/** Vlna 25 kolo 18 (stopa pravda): řádky předávací zprávy s otázkami pro uživatele k hodnotám bez zdroje (R23). */
import { tr } from "../i18n";

export function askLines(asks: readonly string[]): string[] {
  return [tr("Otázky pro uživatele ({0}):", asks.length), ...asks.slice(0, 20).map((q, i) => `  ${i + 1}) ${q}`)];
}
