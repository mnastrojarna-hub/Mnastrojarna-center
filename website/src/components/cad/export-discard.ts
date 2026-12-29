/**
 * Vlna 25, kolo 2 (fix, nález ověření VER-2): zrušený nebo odmítnutý export nesmí nechat prázdný soubor (0 B).
 *
 * Dialog „Uložit jako“ (File System Access API, `showSaveFilePicker`) soubor s NOVÝM názvem založí hned jako prázdný.
 * Zrušená úloha (fronta i běžící převod) nebo odmítnutý STEP pak dřív nechal v cílové složce 0 B soubor. Kolo 1 (PR #170)
 * mazání vypnulo, protože dialog mohl vybrat EXISTUJÍCÍ soubor a `remove()` by smazal cizí data.
 *
 * Řešení obou rizik: rozhoduje obsah cíle v okamžiku zrušení, ne předpoklad.
 *  * soubor má 0 B → vznikl dialogem (nebo byl prázdný) – odstraní se (`handle.remove()`), nic se neztratí;
 *  * soubor má data → existující soubor – zůstane beze změny (zápis přes `createWritable` se bez `close()` nepromítne);
 *  * velikost nejde zjistit (prohlížeč bez `getFile`) nebo chybí `remove` → nic se nemaže a záznam úlohy to řekne
 *    („prázdný soubor mohl zůstat“) – nikdy tichý 0 B soubor.
 */
import { tr } from "@/cad/i18n";
import type { ExportTarget } from "./export-run";
import { noteBug } from "@/cad/w28hlaseni/quiet";

export type DiscardOutcome = "none" | "removed" | "kept-existing" | "left-empty" | "unknown";

type FsHandle = { getFile?: () => Promise<{ size: number }>; remove?: () => Promise<void> };

/** úklid cíle zrušeného / nezapsaného exportu (viz hlavička) */
export async function discardEmptyTarget(t: ExportTarget | null): Promise<DiscardOutcome> {
  const h = t?.handle as FsHandle | null | undefined;
  if (!h) return "none";
  let size: number | null = null;
  try {
    if (typeof h.getFile === "function") size = (await h.getFile()).size;
  } catch {
    size = null;
  }
  if (size === null) return "unknown";
  if (size > 0) return "kept-existing";
  if (typeof h.remove !== "function") return "left-empty";
  try {
    await h.remove();
    return "removed";
  } catch (bug0) {
    noteBug(bug0, "export-discard.discardEmptyTarget");
    return "left-empty";
  }
}

/** poznámka záznamu úlohy k výsledku úklidu (prázdné = nic dalšího k poznamenání) */
export function discardNote(o: DiscardOutcome): string {
  if (o === "removed") return tr("soubor nebyl zapsán – prázdný soubor z dialogu odstraněn");
  if (o === "kept-existing") return tr("soubor nebyl zapsán – existující soubor zůstal beze změny");
  if (o === "left-empty") return tr("soubor nebyl zapsán (0 B) – prázdný soubor z dialogu nešlo odstranit, smažte ho");
  return tr("soubor nebyl zapsán");
}
