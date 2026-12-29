/**
 * ST28-07: šířka textu písmem Roboto z tabulky šířek znaků – stejná v prohlížeči i v příkazové řádce. Dřív prohlížeč měřil
 * na plátně a příkazová řádka brala 0,62 výšky na každý znak: zarovnané texty téhož výkresu se v PDF lišily až o 0,8 mm.
 * Prostrkání dvojic (kerning) se nepočítá – PDF ho nemá.
 */
import { ROBOTO_BOLD, ROBOTO_REGULAR, type WidthRun } from "./roboto-widths";

/** výška textu = výška verzálek = 0,72 × velikost písma (jako při vykreslení) */
const CAP = 720;
const table = (runs: readonly WidthRun[]): Map<number, number> => {
  const m = new Map<number, number>();
  for (const [from, ws] of runs)
    ws.split(" ").forEach((w, i) => {
      if (w !== "0") m.set(from + i, Number(w));
    });
  return m;
};
let regular: Map<number, number> | null = null;
let bold: Map<number, number> | null = null;

export const isRoboto = (font: string): boolean => /^(?:(?:bold|normal|italic|\d{3})\s+)*["']?(?:Roboto|Standard)\b/i.test(font.trim());

/** šířka textu výšky 1 písmem Roboto; znak mimo tabulku = průměrný znak */
export function robotoWidth(s: string, isBold = false): number {
  const t = isBold ? (bold ??= table(ROBOTO_BOLD)) : (regular ??= table(ROBOTO_REGULAR));
  let w = 0;
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (c >= 0x300 && c < 0x370) continue; // samostatná diakritika
    w += t.get(c) ?? 560;
  }
  return w / CAP;
}
