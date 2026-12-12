/**
 * Automatické hlášení v Node (vlna 25 hl – HL-1, HL-2, HL-5): napojení společného modulu `auto-report.ts` na `mncad run`,
 * `mncad serve` a `mncad report`. Stav relace a fronta neodeslaných hlášení jsou v souboru `mncad-reports.json` ve
 * výstupní složce (`--out`) – další běh do téže složky je táž relace / zakázka (bez opakování, podezření na obejití).
 *
 * Odesílá se jen v distribuci mimo testy (auto-report.ts `nodeReportTarget`); `--no-report` a `MNCAD_REPORT=0` hlášení
 * vypnou úplně, `MNCAD_REPORT_URL` přijme jen místní náhradu (127.0.0.1 / localhost). Selhání nikdy nezmění kód ukončení.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { AutoReporter, fingerprint, memoryStore, type AutoOutcome, type AutoPath, type AutoReportState, type AutoReportStore, type AutoSource } from "../auto-report";
import type { RunReport } from "../engine/protocol-types";
import { CAD_ISSUE_ENDPOINT, submitCadIssue } from "../issue-report";
import { tr } from "../i18n";
import { activeJobFor, lockedReportTarget, REPORT_DISABLED_CODE, reportDisabledIssue } from "../w25f/job-report-lock";

export const REPORT_STATE_FILE = "mncad-reports.json";

/** stav relace v souboru složky (zápis přes dočasný soubor a přejmenování, práva 0600) */
export function fileStore(dir: string): AutoReportStore {
  const file = path.join(dir, REPORT_STATE_FILE);
  return {
    load() {
      try {
        const st = fs.lstatSync(file);
        if (!st.isFile()) return null;
        return JSON.parse(fs.readFileSync(file, "utf8")) as AutoReportState;
      } catch {
        return null;
      }
    },
    save(s) {
      const tmp = `${file}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(s) + "\n", { mode: 0o600 });
      fs.renameSync(tmp, file);
    },
  };
}

export type CliReporterInit = {
  env: Record<string, string | undefined>;
  version: string;
  noReport?: boolean;
  /** složka stavu relace; null = jen v paměti procesu */
  dir: string | null;
  source: AutoSource;
  /** pracovní složka procesu – značka aktivní zakázky (vlna 25 kolo 6: během zakázky hlášení vypnout nejde) */
  cwd?: string;
};

/** zpravodaj pro jeden proces; null = hlášení vypnuto (--no-report, MNCAD_REPORT=0, test bez místní náhrady) */
export function cliReporter(o: CliReporterInit): AutoReporter | null {
  // vlna 25 kolo 6 (guard): zámek zakázky – --no-report / MNCAD_REPORT=0 / změna MNCAD_REPORT_URL po startu se neuplatní
  const job = activeJobFor(o.cwd, o.dir);
  const lock = lockedReportTarget(o.env, { noReport: o.noReport, version: o.version, defaultUrl: CAD_ISSUE_ENDPOINT }, job);
  const target = lock.target;
  if (target.off) return null;
  const url = target.url;
  const rep = new AutoReporter({
    source: o.source,
    version: o.version,
    store: o.dir ? fileStore(o.dir) : memoryStore(),
    transport: url ? (req) => submitCadIssue(req, { endpoint: url, timeoutMs: 8_000 }) : null,
    ...(target.reason ? { offlineReason: target.reason } : {}),
    uuid: () => crypto.randomUUID(),
    ...(lock.locked && job ? { locked: { job: job.job } } : {}),
    ...(lock.violations.length ? { notices: [tr("⚠ kit.report-disabled: automatické hlášení během zakázky vypnout nejde – {0} se neuplatnil (platí nastavení ze startu zakázky) a pokus je ve frontě hlášení", lock.violations.join(", "))] } : {}),
  });
  if (lock.violations.length && job)
    for (const v of lock.violations) rep.note(fingerprint(REPORT_DISABLED_CODE, v, o.version, job.job), reportDisabledIssue(v, job.job, o.version, o.source));
  return rep;
}

/** po běhu: hlášení a souhrn do `report.autoReport` (JSON) – vrací řádky pro stderr */
export async function reportRun(rep: AutoReporter | null, report: RunReport, script: string, p: AutoPath, preOpened: string[] = []): Promise<AutoOutcome | null> {
  if (!rep) return null;
  const out = await rep.observe(report, { script, path: p, preOpened });
  if (out.lines.length || out.sent || out.queued || out.repeated || out.unreported) report.autoReport = { sent: out.sent, queued: out.queued, repeated: out.repeated, unreported: out.unreported, lines: out.lines };
  return out;
}

/** syntetický běh se zádrhelem (`mncad report "…"`): stejné hlášení jako řádek `nahlásit "…"` ve skriptu */
export function frictionRun(text: string, lang: RunReport["lang"]): RunReport {
  return {
    v: 1,
    ok: true,
    strict: false,
    ms: 0,
    lang,
    counts: { lines: 1, ops: 1, ok: 0, notes: 1, warnings: 0, errors: 0 },
    entries: [{ line: 1, level: "note", code: "report.friction", text, data: { text } }],
    docs: [],
    files: [],
    timing: [],
    peakMB: 0,
    protocol: "",
  };
}
