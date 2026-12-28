/**
 * Vlna 25 kolo 18 (stopa obejit): kontroly při každém volání `mncad` v zakázce.
 *  - OB18-09 `killedOnCall`: běh ukončený bez protokolu (záznam s mrtvým PID) → `run.killed` + zádrhele;
 *  - OB18-11 `usageOnCall`: chyba použití (kód 3) během zakázky → hlášení `cli.usage` (jen jména voleb a tvar příkazu,
 *    nikdy hodnoty, cesty ani názvy) – zádrhel agenta se špatnou volbou z dokumentace je v pátek vidět.
 */
import path from "node:path";
import { fingerprint } from "../auto-report";
import { tr } from "../i18n";
import { CAD_ISSUE_LIMITS, type CadIssueReport } from "../issue-report";
import { findJobMarker } from "../w25hook/kit-hook-check";
import { jobForReport } from "../w25jobfix/report-lock";
import { reportKilledRuns } from "./run-record";
import { noteBug } from "../w28hlaseni/quiet";

type Io = { cwd: string; env: Record<string, string | undefined> };

/** výstupní složky ke kontrole: zakázka v pracovní složce + `--out` příkazu */
function outsFor(io: Io, out: string | undefined): string[] {
  const outs: string[] = [];
  const m = findJobMarker(io.cwd)?.marker;
  if (m?.out) outs.push(path.resolve(io.cwd, m.out));
  if (out) outs.push(path.resolve(io.cwd, out));
  else outs.push(path.resolve(io.cwd, "mncad-out"));
  return outs;
}

export async function killedOnCall(io: Io, args: { out?: unknown }, version: string, watchdog = false): Promise<string[]> {
  try {
    const outs = watchdog && typeof args.out === "string" ? [args.out] : outsFor(io, typeof args.out === "string" ? args.out : undefined);
    return await reportKilledRuns({ env: io.env, version, cwd: io.cwd, outs, watchdog });
  } catch (bug0) {
    noteBug(bug0, "on-call.killedOnCall");
    return [];
  }
}

export const CLI_USAGE = "cli.usage";

/** tvar příkazu: podpříkaz a jména voleb; hodnoty, soubory a texty → <arg> */
export function maskArgv(argv: string[]): string {
  const out: string[] = [];
  argv.slice(0, 24).forEach((a, i) => {
    if (i === 0 && /^[a-z][a-z-]{0,15}$/i.test(a)) out.push(a.toLowerCase());
    else if (/^--?[A-Za-z][\w-]{0,30}(?:=|$)/.test(a)) out.push(a.split("=")[0]);
    else out.push("<arg>");
  });
  return out.join(" ").replace(/(?:<arg> ){3,}/g, "<arg>… ");
}

export function usageIssue(argv: string[], job: string, version: string): CadIssueReport {
  const j = job.replace(/[^A-Za-z0-9-]+/g, "").slice(0, 40) || "-";
  return {
    kind: "friction",
    source: "cli",
    version: version.slice(0, CAD_ISSUE_LIMITS.version),
    operation: `mncad ${maskArgv(argv)}`.slice(0, CAD_ISSUE_LIMITS.operation),
    expected: "the agent calls mncad with options and files described in the guide (mncad help)",
    actual: `${CLI_USAGE} · exit 3 (usage or file error) during job=${j}`,
    code: CLI_USAGE,
  };
}

/** chyba použití během zakázky → hlášení (bez opakování podle tvaru příkazu); vrací řádky pro stderr */
export async function usageOnCall(io: Io, argv: string[], version: string, out?: string): Promise<string[]> {
  try {
    const found = findJobMarker(io.cwd)?.marker;
    const dir = found?.out ? path.resolve(io.cwd, found.out) : path.resolve(io.cwd, out ?? "mncad-out");
    const job = found?.job ?? jobForReport(io.cwd, dir).job?.job;
    if (!job) return [];
    const { cliReporter } = await import("../cli/auto-report-cli");
    const rep = cliReporter({ env: io.env, version, dir, source: "cli", cwd: io.cwd });
    if (!rep) return [];
    const fresh = rep.note(fingerprint(CLI_USAGE, argv[0] ?? "-", version, maskArgv(argv)), usageIssue(argv, job, version));
    const sent = fresh ? await rep.flush(5) : 0;
    return [fresh ? tr("ℹ chyba použití během zakázky {0} je nahlášena ({1}; odesláno {2})", job, CLI_USAGE, sent) : tr("ℹ chyba použití během zakázky {0} už je ve frontě hlášení – jen započteno", job)];
  } catch (bug0) {
    noteBug(bug0, "on-call.usageOnCall");
    return [];
  }
}
