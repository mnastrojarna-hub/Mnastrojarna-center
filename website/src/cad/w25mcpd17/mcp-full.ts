/**
 * Vlna 25, kolo 17 (mcpd, AG17-06): MCP `run` a výpisy s id kót.
 *
 * Stručný protokol (rozpočet 2048 B) dává u `kóty zdroje`, `výkres stav vše`, `nápověda` jen souhrnný řádek „= …“ (výpis
 * s id je jen v plném protokolu), případně značku „… N entries … in protocol-full.txt“ – MCP ten soubor dřív nezapsal, takže
 * id kót aN (R23 `kóta aN doplní zákazník`, `výkres tolerance aN …`) agent přes MCP nezjistil. Teď:
 *  - má-li běh výpisy (záznam s `detail`) nebo přebytek, zapíše se plný protokol do `<výstupní složka>/protocol-full.txt`;
 *  - nástroj `run` má volbu `full` (= CLI --full): odpověď nese plný protokol (výpisy s id aN celé);
 *  - za značkou přebytku řádek ℹ s absolutní cestou souboru a radou `full=true`.
 */
import { OVERFLOW_FILE } from "../engine/protocol";
import { recordRun } from "../w28behy/run-archive";
import type { RunReport } from "../engine/protocol-types";
import { tr } from "../i18n";
import { CliFileSink } from "../cli/file-sink";

/** zapíše přebytek do protocol-full.txt výstupní složky; vrací řádky ℹ do odpovědi nástroje (prázdné = nic navíc) */
export function mcpOverflowLines(fin: RunReport, outDir: string, full: boolean): string[] {
  try {
    // AU28-01: každý běh má svůj záznam; bez plného protokolu se starší soubor pod týmž názvem nenechá
    const { full: p } = recordRun(CliFileSink.create(outDir), fin, !!fin.overflow || fin.entries.some((e) => e.detail));
    if (!p) return [];
    if (fin.overflow) fin.overflow = { ...fin.overflow, file: p };
    return full ? [] : [tr("ℹ úplný protokol (výpisy s id kót aN – kóty zdroje, výkres stav vše, nápověda): {0} – nebo nástroj run s full=true", p)];
  } catch (e) {
    return [tr("mcad: {0} se nepodařilo zapsat: {1}", OVERFLOW_FILE, (e as Error).message), ...(full ? [] : [tr("ℹ úplný výpis s id kót: nástroj run s full=true")])];
  }
}
