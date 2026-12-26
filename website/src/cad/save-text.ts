import { tr } from "./i18n";
import type { SavedFile } from "../lib/save-file";

/**
 * Hlášení po zápisu (E8): „uloženo“ jen tehdy, když soubor zapsala aplikace sama (dialog Uložit jako). Bez něj soubor jen
 * předává prohlížeči ke stažení – jestli ho uživatel v dialogu prohlížeče uloží, nebo zruší, aplikace nevidí.
 */
export const savedText = (what: string, t: SavedFile): string =>
  t.handle ? tr("{0} uloženo: {1}", what, t.name) : tr("{0} vygenerováno a předáno prohlížeči ke stažení: {1}", what, t.name);
