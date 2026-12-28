/**
 * Vlna 25 kolo 6 (stopa replay): ukázky příkazů z dokumentace programově – každý řádek tabulky AGENT_COMMANDS a jeho první
 * ukázka z návodu pro AI (AGENT_GUIDE), která se přečte parserem bez chyby. Stejné pravidlo hlavy příkazu jako test VS-6
 * (commands-examples-w25.test.ts); tady jako modul, aby z něj mohl brát korpus přehrání deníku.
 */
import { AGENT_COMMANDS, parseAgentText } from "../agent";
import { AGENT_GUIDE } from "../agent-guide";
import { noteBug } from "../w28hlaseni/quiet";

const fold = (s: string) => s.toLowerCase().normalize("NFC");

/** hlava příkazu: první varianta, nejvýš dvě slova; slovo s alternativami `a|b` = kterákoli z nich */
export function commandHead(cmd: string): string[][] {
  const first = cmd.split(" · ")[0].trim();
  if (first.startsWith("{")) return [["{"]];
  const out: string[][] = [];
  for (const x0 of first.split(/\s+/)) {
    const alts = x0.replace(/:$/, "").split("|");
    const word = out.length === 0 ? /^[\p{Ll}\d][\p{Ll}\d-]*$/u : /^[\p{Ll}][\p{Ll}-]*$/u;
    if (!alts.every((a) => word.test(a)) || out.length >= 2) break;
    out.push(alts);
    if (x0.endsWith(":")) break;
  }
  return out;
}
export const headName = (cmd: string): string => commandHead(cmd).map((a) => a.join("|")).join(" ");

const matchesHead = (f: string, h: string[][]): boolean => {
  const w = f.split(/[\s:]+/);
  return h.every((alts, i) => alts.includes(w[i]));
};

/** všechny ukázky návodu: řádky bloků kódu (blok JSON celý) a text v `…` */
export function guideExamples(guide = AGENT_GUIDE): string[] {
  const out: string[] = [];
  for (const m of guide.matchAll(/```[^\n]*\n([\s\S]*?)```/g)) {
    if (m[1].trim().startsWith("{")) out.push(m[1].trim());
    for (const l of m[1].split("\n")) if (l.trim() && !l.trim().startsWith("#")) out.push(l.trim());
  }
  for (const m of guide.matchAll(/`([^`\n]+)`/g)) out.push(m[1].trim());
  return [...new Set(out)];
}

export const parses = (e: string): boolean => {
  try {
    const p = parseAgentText(e);
    return !p.errors.length && p.ops.length > 0;
  } catch (bug0) {
    noteBug(bug0, "command-examples.parses");
    return false;
  }
};

export type RowExample = { row: string; head: string; example: string | null };

/** řádek tabulky → první parsovatelná ukázka z návodu (null = žádná; VS-6 to hlídá zvlášť) */
export function rowExamples(): RowExample[] {
  const ex = guideExamples().filter((e) => !e.includes("\n"));
  return AGENT_COMMANDS.map((c) => {
    const h = commandHead(c.cmd);
    const head = h.map((a) => a.join("|")).join(" ");
    const example = ex.find((e) => (head === "{" ? fold(e).startsWith("{") : matchesHead(fold(e), h)) && parses(e)) ?? null;
    return { row: c.cmd, head, example };
  });
}
