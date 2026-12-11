/**
 * Počátek deníku zakázky (vlna 25 kolo 3, A10/A22): zakázka začatá MIMO skript, který dokument založil – `mncad start`,
 * MCP nástroj `start`, `window.mncad.start()`, konzole v prohlížeči (`zakázka začít` nad otevřenou záložkou) – by jinak měla
 * deník bez příkazu, který dokument vytvořil. Přehrání v čisté relaci (engine/provenance-replay.ts) pak nenašlo dokument
 * téhož názvu („přehrání deníku nevytvořilo dokument …“) a poctivá nativní práce nikdy nedostala štítek NATIVNÍ.
 *
 * Řešení: při začátku zakázky se do deníku zapíše první řádek = nativní příkaz, který založí PRÁZDNÝ dokument téhož názvu
 * a druhu (`nový díl "X" znovu`, `nová sestava "X" znovu`, `2d nový "X" mm`). Je to pravda jen pro prázdný dokument – obsah, který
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
  // `znovu`: v čisté relaci přehrání drží jméno úvodní prázdné záložky („Nový díl“) – bez `znovu` by dokument dostal
  // jméno „Nový díl 2“ a přehrání by ho nenašlo (konzole v prohlížeči začíná zakázku právě nad úvodní záložkou)
  if (k === "assembly") return `nová sestava ${q(doc.name)} znovu`;
  if (k === "draft") {
    const units = (doc.draft as { vars?: { units?: string } } | undefined)?.vars?.units ?? "mm";
    return `2d nový ${q(doc.name)} ${units}`;
  }
  return `nový díl ${q(doc.name)} znovu`;
}

/** řádek deníku na začátku zakázky (`line: null`, čas začátku zakázky) */
export const genesisEntry = (doc: CadDoc, at: string): JobLogEntry => ({ line: null, at, cmd: genesisCommand(doc), result: "ok" });

/** zakázka s prvním řádkem deníku pro dokument, na kterém začíná (deník ještě prázdný) */
export function withGenesis(job: CadJob, doc: CadDoc): CadJob {
  if (job.journal.length) return job;
  return { ...job, journal: [genesisEntry(doc, job.started)] };
}

/** řádek počátku deníku → název a druh dokumentu (null = jiný řádek); přehrání ho nespouští jako příkaz, ale založí dokument */
export function parseGenesis(line: string): { name: string; kind: "part" | "assembly" } | null {
  const m = /^(nový díl|nová sestava) "([^"]*)" znovu$/.exec(line.trim());
  return m ? { name: m[2], kind: m[1] === "nová sestava" ? "assembly" : "part" } : null;
}
