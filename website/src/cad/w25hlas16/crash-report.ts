/**
 * Vlna 25 kolo 16 (stopa hlas, HL16-2): neočekávaný pád příkazu `mncad …` se VŽDY nahlásí sám (`cli.crash`).
 *
 * Dřív: výjimka z kontroly odpovědi (`mncad odpoved --stop` z háku Stop) skončila „neočekávaná chyba“ s kódem 4, hák
 * zablokoval tah a do fronty nedorazilo nic – o chybě MNCADu se nikdo nedozvěděl. Teď se pád zařadí do fronty výstupní
 * složky (`--out`, jinak `mncad-out`, když existuje) a hned se zkusí odeslat. Obsah: příkaz (jen název a přepínače),
 * zpráva chyby očištěná jako věta (redact.ts) a názvy funkcí z vrcholu zásobníku – nikdy cesty, argumenty ani soubory.
 */
import fs from "node:fs";
import path from "node:path";
import { fingerprint } from "../auto-report";
import { cliReporter } from "../cli/auto-report-cli";
import { tr } from "../i18n";
import type { CadIssueReport } from "../issue-report";
import { redactSentence } from "./redact";
import { reproTail } from "./repro-context";

export const CLI_CRASH = "cli.crash";

/** názvy funkcí z vrcholu zásobníku (bez cest a čísel řádků svazku) */
export function stackFrames(e: unknown, n = 6): string[] {
  const st = e instanceof Error && e.stack ? e.stack : "";
  const out: string[] = [];
  for (const l of st.split("\n").slice(1)) {
    const m = /^\s*at\s+(?:async\s+)?([\w$.<>]+)\s*\(/.exec(l);
    if (m) out.push(m[1].replace(/[^\w$.<>]/g, "").slice(0, 40));
    if (out.length >= n) break;
  }
  return out;
}

export function crashIssue(cmd: string, flags: readonly string[], e: unknown, version: string, tail: string): CadIssueReport {
  const msg = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  const frames = stackFrames(e);
  return {
    kind: "bug",
    source: "cli",
    version,
    operation: `mncad ${cmd}${flags.length ? ` ${flags.join(" ")}` : ""} · unexpected error`,
    expected: "the command finishes without an unexpected error; a failed check reports and continues",
    actual: `${CLI_CRASH} · ${redactSentence(msg, [], 400)} · at ${frames.join(" < ") || "-"} · ${tail}`,
    code: CLI_CRASH,
  };
}

/** zařadí pád do fronty a zkusí odeslat; vrací řádky pro stderr (nikdy nevyhodí výjimku) */
export async function reportCrash(o: { argv: readonly string[]; cmd: string; out?: string; cwd: string; env: Record<string, string | undefined>; version: string; error: unknown }): Promise<string[]> {
  try {
    const dir = path.resolve(o.cwd, o.out ?? "mncad-out");
    const useDir = fs.existsSync(dir) && fs.statSync(dir).isDirectory() ? dir : null;
    const rep = cliReporter({ env: o.env, version: o.version, dir: useDir, source: "cli", cwd: o.cwd });
    if (!rep) return [tr("ℹ pád MNCADu se nenahlásil – automatické hlášení je vypnuté; nahlaste ručně: mncad report \"{0} {1}\"", CLI_CRASH, o.cmd)];
    const flags = [...new Set(o.argv.filter((a) => /^--?[a-z][\w-]*$/i.test(a)))].slice(0, 8);
    const issue = crashIssue(o.cmd, flags, o.error, o.version, reproTail({ dir: useDir ?? dir, cwd: o.cwd, cmd: `mncad ${o.cmd}` }));
    const st = rep.snapshot();
    const fp = fingerprint(CLI_CRASH, o.cmd, o.version, stackFrames(o.error, 3).join("<") || String((o.error as Error)?.message ?? o.error).slice(0, 60));
    if (st.seen[fp]) st.seen[fp].count++;
    else {
      st.seen[fp] = { count: 1 };
      rep.queueInto(st, fp, issue);
    }
    rep.commit(st);
    const sent = await rep.flush(10);
    return [sent ? tr("ℹ pád MNCADu nahlášen ({0}, odesláno {1})", CLI_CRASH, sent) : tr("ℹ pád MNCADu je ve frontě hlášení ({0} neodeslaných) – odejde příště nebo mncad report --flush", rep.pending)];
  } catch (e) {
    return [tr("ℹ pád MNCADu se nepodařilo nahlásit: {0}", e instanceof Error ? e.message : String(e))];
  }
}
