/**
 * Vlna 25, kolo 17 (mcpd, AG17-05): nástroj MCP `start` ve složce, kde už běží zakázka.
 *
 * Nový tah agenta (nové okno, restart klienta) volá podle instructions / SKILL nejdřív `start`. Dřív to ve složce s běžící
 * zakázkou dalo isError, do fronty šlo hlášení blocker `kit.marker-overwrite` (MCAD žádnou chybu neudělal) a řádek P radil
 * „začni nástrojem start“ – smyčka. Teď:
 *  - značka běžící zakázky v pracovní složce se SHODNOU výstupní složkou = pokračování: `start` značku nepřepíše, naváže
 *    relaci / dokument zakázky, vrátí pravidla a povinné kapitoly (jako start) a výslovně řekne, že jde o pokračování
 *    (a jak začít jinou zakázku); bez hlášení, bez isError;
 *  - zakázka s jinou výstupní složkou (nebo značka ve složce nad) = odmítnutí jako dřív (guardStart, hlášení), ale řádek P
 *    vede k pokračování v té zakázce, ne k dalšímu `start`.
 */
import fs from "node:fs";
import path from "node:path";
import { tr } from "../i18n";
import { jobKindLabel, type CadJob } from "../job";
import { jobStartText } from "../job-start";
import type { PolicyLang } from "../agent-strict-policy";
import { mcpBoundJob } from "../w25jobfix/mcp-job";
import { findJobMarker } from "../w25hook/kit-hook-check";
import type { JobMarker } from "../cli/job-marker";
import { noteBug } from "../w28hlaseni/quiet";

/** běžící zakázka, ve které MCP `start` pokračuje (značka v `cwd` se shodnou výstupní složkou), jinak null */
export function mcpContinueJob(cwd: string, outDir: string): JobMarker | null {
  try {
    return mcpBoundJob(cwd, outDir);
  } catch (bug0) {
    noteBug(bug0, "mcp-continue.mcpContinueJob");
    return null;
  }
}

function jobOfFile(file: string): CadJob | null {
  try {
    const j = (JSON.parse(fs.readFileSync(file, "utf8")) as { job?: CadJob }).job;
    return j && typeof j.id === "string" ? j : null;
  } catch (bug0) {
    noteBug(bug0, "mcp-continue.jobOfFile");
    return null;
  }
}

/** text odpovědi `start` při pokračování: co běží, co agent zadal, pravidla a kapitoly, jak začít jinou zakázku */
export function mcpContinueText(m: JobMarker, asked: { kind?: string; title?: string }, lang: PolicyLang): string {
  const job = jobOfFile(m.file);
  const title = job?.title;
  const head = tr("ℹ zakázka {0} v této složce už běží{1} – start ji nepřepíše a MCP v ní pokračuje (žádná chyba, nic se nehlásí)", m.job, title ? tr(" („{0}“, druh {1})", title, jobKindLabel(job!.kind)) : "");
  const differs = !!asked.title && !!title && asked.title.trim() !== title.trim();
  const lines = [head];
  if (differs) lines.push(tr("Zadal jsi „{0}“ – to je jiná zakázka. Novou začni v jiné výstupní složce (mcad mcp --out <složka>), nebo ať člověk běžící zakázku ukončí (mcad end); jinak pokračuj v běžící.", asked.title!));
  lines.push(tr("Další krok: nástroj run (stav zakázky: nástroj stav)."));
  // pravidla a povinné kapitoly jako u start – bez řádku „zakázka … začata“
  if (job) lines.push("", ...jobStartText(job, lang).slice(1));
  return lines.join("\n");
}

/** řádek P po odmítnutém `start` (běžící zakázka jinde): pokračovat v ní, ne další start */
export function mcpBlockedStartP(cwd: string): string | null {
  const found = findJobMarker(cwd);
  if (!found) return null;
  const m = found.marker;
  const out = m.out ? path.resolve(path.dirname(found.file), m.out) : path.dirname(found.file);
  return `P ${tr("zakázka {0} běží s výstupní složkou {1} – pokračuj v ní (mcad mcp --out {1}, nebo mcad run … --resume), nebo ať ji člověk ukončí: mcad end; další start ji nepřepíše", m.job, path.relative(cwd, out) || out)}`;
}
