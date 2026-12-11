/**
 * Vlna 25 kolo 4 (stopa ux, nález cizího agenta T02 bod 3): mezikrok zakázky nesmí vydat STEP / PDF.
 *
 * Agent v zakázce pracuje po bězích (`mncad run … --resume`). Dřív výchozí `--formats auto` na konci KAŽDÉHO běhu zapsal
 * STEP a PDF – i ve chvíli, kdy model nesl zástupnou hodnotu chybějícího rozměru, kterou agent teprve v dalším běhu
 * označil „?“ (R23). Na disku tak ležel výkres bez otazníku a STEP bez upozornění R23 = skrytý odhad. Výstupy zakázky
 * proto vydává `předat` (protokol R24, výkres s „?“, STEP s hlavičkou R23) nebo výslovný příkaz (`export step`,
 * `výkres export pdf`, `--formats step,pdf`); běh v aktivní zakázce bez `předat` zapíše z `--formats auto` jen `.mncad`
 * (a relaci) a řekne to ℹ `out.job-interim`. Mimo zakázku se `auto` nemění.
 */
import { activeJob } from "../job";
import type { CadDoc } from "../types";
import type { Entry } from "../engine/protocol-types";
import type { Formats } from "./args";

/** běh obsahoval předání (`předat` – ℹ/⚠ handover.*) */
export const runHandedOver = (entries: readonly Entry[]): boolean => entries.some((e) => !!e.code && e.code.startsWith("handover."));

/**
 * Výstupní formáty závěru běhu: `auto` u hlavního dokumentu s aktivní zakázkou v běhu se skriptem bez `předat` = jen
 * `.mncad` (`interim: true`); jinak beze změny (i výslovný export bez skriptu – MCP `export`).
 */
export function interimFormats(main: CadDoc | null | undefined, formats: Formats, entries: readonly Entry[]): { formats: Formats; interim: boolean } {
  if (formats !== "auto" || !main || main.kind === "draft" || !activeJob(main) || runHandedOver(entries)) return { formats, interim: false };
  // běh bez řádků skriptu = výslovný export stavu relace (MCP nástroj `export`, `mncad run` s prázdným skriptem) – vydá vše
  if (!entries.some((e) => typeof e.line === "number" && e.line > 0)) return { formats, interim: false };
  return { formats: ["mncad"], interim: true };
}
