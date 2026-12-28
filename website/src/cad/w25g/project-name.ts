/**
 * Vlna 25 kolo 7 (qr, cizí agent T05): název projektu `.mcad` bez zadaného názvu = název dokumentu, stejně jako `.mcad`
 * ze závěru běhu CLI (`--formats auto`, engine/files.ts `writeDocFormat`). Dřív `uložit` psal ASCII podobu („Priruba.mcad“)
 * a závěr běhu název s diakritikou („Příruba.mcad“) – jeden dokument měl ve složce dva projektové soubory. Neplatné znaky
 * názvu souboru nahradí `outFileName` (agent-out.ts).
 */
import { FORMAT_EXT, outFileName } from "../agent-out";

export function projectFileName(given: string | undefined, docName: string): string {
  return outFileName(given ?? docName, "model", FORMAT_EXT.mcad);
}
