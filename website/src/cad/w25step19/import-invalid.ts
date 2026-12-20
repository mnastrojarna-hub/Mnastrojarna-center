/**
 * Vlna 25 kolo 19 (stopa step, N19-10): neplatné těleso, které nevzniklo z prvků MNCADu, ale z importovaného souboru.
 *
 * Zpráva z fronty (neutrálně): těleso kola 1485 a 427 ploch `solid.invalid`, u dílu `features=0/0/0` resp. `1/0/0` – tedy bez
 * modelovacích prvků (jen import). Ozubená kola stavěná MNCADem (čelní, šikmé, šípové, s nábojem, s polem otvorů) jsou
 * přesně platná (w25step19/import-invalid.test.ts); syntetický neplatný STEP otevřený v MNCADu dával `solid.invalid` s radou
 * „oprav vadný prvek ve stromu“ – žádný takový prvek není, vadu má vstupní soubor. Text teď říká zdroj a co dělat.
 */
import { tr } from "../i18n";
import type { CadDoc } from "../types";

/** soubory importu, ze kterých těleso dílu pochází, když díl nemá jiný prvek s tělesem (skici a roviny nepočítá); jinak null */
export function importOnlySources(doc: CadDoc | null | undefined): string[] | null {
  if (!doc || (doc.kind ?? "part") !== "part") return null;
  const solidish = doc.features.filter((f) => !f.suppressed && f.type !== "sketch" && f.type !== "datum");
  if (!solidish.length || solidish.some((f) => f.type !== "import")) return null;
  return [...new Set(solidish.map((f) => (f as { fileName?: string }).fileName || "?"))];
}

/** text ✗ solid.invalid pro těleso z importu */
export function importInvalidText(name: string, check: string, files: readonly string[]): string {
  return tr("konečné těleso dílu „{0}“ je neplatné (valid=0, kontrola {1}) – těleso pochází z importovaného souboru ({2}), ne z prvku MNCADu: vadu má vstupní soubor; vyžádej opravený soubor od zdroje nebo díl postav nativně v MNCADu, výsledek nepředávej", name, check, files.join(", "));
}
