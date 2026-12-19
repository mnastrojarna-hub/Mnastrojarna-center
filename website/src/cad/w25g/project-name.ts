/**
 * Vlna 25 kolo 7 (qr, cizí agent T05): název projektu `.mncad` bez zadaného názvu = název dokumentu, stejně jako `.mncad`
 * ze závěru běhu CLI (`--formats auto`, engine/files.ts `writeDocFormat`). Dřív `uložit` psal ASCII podobu („Priruba.mncad“)
 * a závěr běhu název s diakritikou („Příruba.mncad“) – jeden dokument měl ve složce dva projektové soubory. Neplatné znaky
 * názvu souboru nahradí `outFileName` (agent-out.ts).
 */
import { FORMAT_EXT, outFileName } from "../agent-out";

export function projectFileName(given: string | undefined, docName: string): string {
  return outFileName(given ?? docName, "model", FORMAT_EXT.mncad);
}
