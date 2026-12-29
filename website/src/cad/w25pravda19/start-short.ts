/**
 * Kolo 19 (pravda), N19-23: `mcad start` vypisoval celý text povinných kapitol návodu (model 329 řádků, výkres 562) –
 * odpověď agenta zahltila a podstatné (ID zakázky, pravidla, dokument, další krok) se v ní ztratilo.
 *
 * Teď: krátká odpověď (zakázka, závazná pravidla, otisky, seznam kapitol, kde je plný text, dokument, další krok) a plný
 * text do souboru `zakazka-start.txt` ve výstupní složce; `mcad start … --full` vypíše vše jako dřív (podrobnosti na
 * vyžádání). Text kapitol je beze změny – mění se jen to, kam jde. `--json` beze změny.
 */
import fs from "node:fs";
import path from "node:path";
import { tr } from "../i18n";
import type { JobKind } from "../job";
import { jobChapters } from "../job-start";
import { quoteGuideText } from "../w25msg/guide-quote";

/** soubor s plnou odpovědí `mcad start` ve výstupní složce */
export const START_FILE = "zakazka-start.txt";

/**
 * Krátká odpověď: blok citovaných kapitol nahradí jedním řádkem s cestou k souboru. Když blok v textu není (en/de –
 * kapitoly se tam necitují), vrátí text beze změny.
 */
export function shortStartText(full: string, kind: JobKind, fileRel: string): string {
  const chapters = jobChapters(kind);
  const block = chapters.map((c) => quoteGuideText(c.text)).join("\n");
  if (!block || !full.includes(block)) return full;
  const lines = block.split("\n").length;
  const ptr = tr("Plný text povinných kapitol ({0} řádků): {1} – přečti ho celý, než začneš modelovat; vypsat sem: mcad start … --full, hledat: mcad help search <slova>", lines, fileRel);
  return full.replace(block, ptr);
}

/**
 * Výstup `mcad start` na stdout: plný text zapíše do `<out>/zakazka-start.txt` a vrátí krátkou odpověď; s `--full`
 * plný text. Zápis souboru selže → plný text (nic se neztratí).
 */
export function startOutput(full: string, kind: JobKind, a: { out: string; full?: boolean }, cwd: string): { text: string; file: string | null } {
  if (a.full) return { text: full, file: null };
  const abs = path.join(path.resolve(cwd, a.out), START_FILE);
  try {
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, full.endsWith("\n") ? full : `${full}\n`);
  } catch {
    return { text: full, file: null };
  }
  const rel = path.relative(cwd, abs) || abs;
  return { text: shortStartText(full, kind, rel), file: rel };
}
