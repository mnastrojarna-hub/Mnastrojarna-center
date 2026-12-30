/**
 * `mcad export_manufacturing_package "zadání"` a další nástroje podle výsledku z příkazové řádky (vlna 28, AG28-01/03).
 * Vstup: zadání jako argument, pole jako volby, nebo celý vstup nástroje v JSON (`--input vstup.json`, `-` = stdin).
 * Kód ukončení: 0 = hotovo, 2 = k potvrzení (soubory vznikly, body čekají na člověka), 1 = blokováno nebo chybí údaje,
 * 3 = chyba vstupu, 7 = ještě běží (jen s --wait; AG28-06, w28uloha/cli.ts).
 */
import fs from "node:fs";
import path from "node:path";
import { DEFAULTS, type McpArgs, type OutcomeArgs } from "../cli/args";
import type { Io } from "../cli/main";
import { tr } from "../i18n";
import { outcomeSchema } from "./names";
import { runOutcome } from "./outcome";

export async function cmdOutcome(a: OutcomeArgs, io: Io): Promise<number> {
  let input: Record<string, unknown> = {};
  const read = async (f: string) => (f === "-" ? await io.readStdin() : fs.readFileSync(path.resolve(io.cwd, f), "utf8"));
  try {
    if (a.input !== undefined) {
      const v = JSON.parse(await read(a.input)) as unknown;
      if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error("JSON object");
      input = v as Record<string, unknown>;
    }
    const { script, ...rest } = a.fields;
    // u opravy a pohybu jsou řádky souboru pole commands
    const lines = "script" in (outcomeSchema(a.tool).properties as object) ? "script" : "commands";
    Object.assign(input, rest, script !== undefined ? { [lines]: await read(script) } : {});
  } catch (e) {
    io.stderr(tr("mcad: vstup nelze přečíst: {0}", (e as Error).message));
    return 3;
  }
  const props = outcomeSchema(a.tool).properties as Record<string, unknown>;
  const words = a.words.join(" ").trim();
  if (words) {
    // první volný argument: zadání, u souborových nástrojů soubor, u opravy složka balíku nebo příkazy, u pohybu příkazy
    const isDir = "dir" in props && input.dir === undefined && a.words.length === 1 && fs.existsSync(path.resolve(io.cwd, words)) && fs.statSync(path.resolve(io.cwd, words)).isDirectory();
    const isFile = "file" in props && input.file === undefined && a.words.length === 1 && /\.(?:stp|step|mcad|mncad)$/i.test(words);
    const key = isDir ? "dir" : isFile ? "file" : "brief" in props ? "brief" : "commands" in props ? "commands" : "file";
    if (input[key] === undefined) input[key] = words;
  }
  if (a.out !== undefined && "out" in props) input.out = a.out;
  const args: McpArgs = { cmd: "mcp", out: a.out ?? DEFAULTS.out, lang: a.lang, timeout: a.timeout, maxMem: a.maxMem, ...(a.auto ? { auto: a.auto } : {}), ...(a.noReport ? { noReport: true } : {}) };
  const long = await (await import("../w28uloha/cli")).outcomeTask(a.tool, input, args, io, { json: a.json, out: args.out, ...(a.wait !== undefined ? { wait: a.wait } : {}) });
  if (long !== null) return long;
  const r = await runOutcome(a.tool, input, { io, args });
  io.stdout(a.json ? JSON.stringify(r.structured ?? { status: "failed", text: r.text }) : r.text);
  if (r.task) return r.task.status === "done" ? 0 : r.task.status === "needs_confirmation" ? 2 : 1;
  return r.isError ? 1 : 0;
}
