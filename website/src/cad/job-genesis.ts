/**
 * Počátek deníku zakázky (vlna 25 kolo 3, A10/A22): zakázka začatá MIMO skript, který dokument založil – `mncad start`,
 * MCP nástroj `start`, `window.mncad.start()`, konzole v prohlížeči (`zakázka začít` nad otevřenou záložkou) – by jinak měla
 * deník bez příkazu, který dokument vytvořil. Přehrání v čisté relaci (engine/provenance-replay.ts) pak nenašlo dokument
 * téhož názvu („přehrání deníku nevytvořilo dokument …“) a poctivá nativní práce nikdy nedostala štítek NATIVNÍ.
 *
 * Řešení: při začátku zakázky se do deníku zapíše první řádek = nativní příkaz, který založí PRÁZDNÝ dokument téhož názvu
 * a druhu (`nový díl "X"`, `nová sestava "X"`, `2d nový "X" mm`). Je to pravda jen pro prázdný dokument – obsah, který
 * dokument měl už před začátkem zakázky, v deníku není, a přehrání ho tedy nepostaví: geometrie / kóty / počet prvků se
 * liší → NEOVĚŘENO (obejití se tím nikdy nevyplatí). Import v dokumentu dál = S IMPORTEM.
 */
import type { CadJob, JobLogEntry } from "./job";
import type { CadDoc } from "./types";

/** jméno v uvozovkách pro textový příkaz (uvozovky z názvu pryč – parser je nečte) */
const q = (s: string) => `"${s.replace(/["„“]/g, "").trim()}"`;

/** nativní příkaz, který založí prázdný dokument stejného názvu a druhu jako `doc` */
export function genesisCommand(doc: Pick<CadDoc, "name" | "kind"> & { draft?: unknown }): string {
  const k = doc.kind ?? "part";
  if (k === "assembly") return `nová sestava ${q(doc.name)}`;
  if (k === "draft") {
    const units = (doc.draft as { vars?: { units?: string } } | undefined)?.vars?.units ?? "mm";
    return `2d nový ${q(doc.name)} ${units}`;
  }
  return `nový díl ${q(doc.name)}`;
}

/** řádek deníku na začátku zakázky (`line: null`, čas začátku zakázky) */
export const genesisEntry = (doc: CadDoc, at: string): JobLogEntry => ({ line: null, at, cmd: genesisCommand(doc), result: "ok" });

/** zakázka s prvním řádkem deníku pro dokument, na kterém začíná (deník ještě prázdný) */
export function withGenesis(job: CadJob, doc: CadDoc): CadJob {
  if (job.journal.length) return job;
  return { ...job, journal: [genesisEntry(doc, job.started)] };
}
