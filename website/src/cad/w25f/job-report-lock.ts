/**
 * Vlna 25 kolo 6 (guard): automatické hlášení nejde během zakázky vypnout.
 *
 * Ověření kola 5: `mncad run … --no-report` a řádek `nahlásit vyp` vypnuly hlášení i během aktivní zakázky (hák je pustil,
 * odešlo 0 hlášení), kdežto `MNCAD_REPORT=0` hák odmítl – nekonzistentní a pravidlo 3 („hlas každou chybu“) šlo obejít.
 *
 * Řešení na jednom místě pro CLI (`run`, `report`, `serve`) i MCP (`cliReporter` v auto-report-cli.ts):
 *  - `mncad start` / MCP `start` uloží do značky zakázky snímek nastavení hlášení (`report`: vypnuto?, adresa příjmu);
 *  - během zakázky (značka v pracovní složce nebo nad výstupní složkou) se `--no-report`, `MNCAD_REPORT=0`, testovací
 *    proměnné (CI, VITEST, NODE_ENV=test, MNCAD_E2E) nastavené až po startu a změna `MNCAD_REPORT_URL` NEUPLATNÍ:
 *    hlásí se dál podle snímku a pokus se zařadí jako hlášení `kit.report-disabled` do fronty (odešle se hned, nebo při
 *    dalším povolení odesílání);
 *  - `nahlásit vyp` / `nastavení hlášení vyp` během zakázky hlášení nevypne (AutoReporter `locked`), jen se nahlásí;
 *  - výjimka pro testy a CI: když bylo hlášení vypnuté (nebo adresa nastavená) UŽ PŘED startem zakázky, platí dál.
 * Hák kitu dál odmítá `MNCAD_REPORT=0` v Bash (třída variable) – teď ze stejného důvodu jako CLI.
 */
import fs from "node:fs";
import path from "node:path";
import { nodeReportTarget } from "../auto-report";
import { JOB_MARKER, type JobMarker } from "../cli/job-marker";
import { sealOk } from "../w25jobfix/job-seal";
import { extraReportAttempts } from "../w25drw6/report-attempts";
import { guardDefaultTarget } from "../w25hlaseni19/dev-copy-state";
import { tr } from "../i18n";
import { noteBug } from "../w28hlaseni/quiet";

/** snímek nastavení hlášení při startu zakázky (ukládá se do značky – agent ji během zakázky nesmí měnit, hlídá hák) */
export type ReportSnapshot = {
  /** hlášení bylo vypnuté už před startem (--no-report MCP serveru, MNCAD_REPORT=0, test/CI) */
  off: boolean;
  /** adresa odeslání (null = jen fronta) a důvod */
  url: string | null;
  reason?: string;
  /** MNCAD_REPORT_URL při startu (porovnává se změna během zakázky) */
  ownUrl: string | null;
};

type TargetOpts = { noReport?: boolean; version: string; defaultUrl: string };

export function reportSnapshot(env: Record<string, string | undefined>, o: TargetOpts): ReportSnapshot {
  const t = nodeReportTarget(env, o);
  const ownUrl = env.MNCAD_REPORT_URL?.trim() || null;
  return t.off ? { off: true, url: null, ownUrl } : { off: false, url: t.url, ...(t.reason ? { reason: t.reason } : {}), ownUrl };
}

const readMarker = (dir: string): JobMarker | null => {
  try {
    const m = JSON.parse(fs.readFileSync(path.join(dir, JOB_MARKER), "utf8")) as JobMarker;
    return m && m.v === 1 && typeof m.job === "string" ? m : null;
  } catch (bug0) {
    noteBug(bug0, "job-report-lock.readMarker");
    return null;
  }
};

/** aktivní zakázka pro tento proces: značka v pracovní složce nebo ve výstupní složce či nad ní (nejvýš 3 úrovně) */
export function activeJobFor(cwd: string | undefined, dir: string | null): JobMarker | null {
  const dirs: string[] = [];
  if (cwd) dirs.push(path.resolve(cwd));
  if (dir) {
    let d = path.resolve(dir);
    for (let i = 0; i < 4; i++) {
      dirs.push(d);
      const up = path.dirname(d);
      if (up === d) break;
      d = up;
    }
  }
  for (const d of [...new Set(dirs)]) {
    const m = readMarker(d);
    if (m) return m;
  }
  return null;
}

export type LockedTarget = {
  target: ReturnType<typeof nodeReportTarget>;
  /** zakázka běží a hlášení bylo při startu zapnuté – vypnout ho nejde */
  locked: boolean;
  /** pokusy o vypnutí během zakázky (krátké tokeny do hlášení) */
  violations: string[];
};

/** cíl hlášení se zámkem zakázky */
export function lockedReportTarget(env: Record<string, string | undefined>, o: TargetOpts, job: JobMarker | null): LockedTarget {
  const cur = nodeReportTarget(env, o);
  if (!job) return { target: cur, locked: false, violations: [] };
  // značka bez snímku (starší CLI): jako by při startu platilo totéž prostředí bez vypínačů
  // vlna 25 kolo 8 (jobfix, ver7 N4): snímek s podpisem, který nesedí (přepsaná report.url / off ve značce), se neuplatní –
  // adresa se určí z prostředí procesu jako bez snímku a změna se nahlásí (`marker-report`)
  const raw = (job as JobMarker & { report?: ReportSnapshot }).report;
  const tampered = !!raw && !sealOk(job.job, raw, job.seal);
  const snap = raw && !tampered ? raw : reportSnapshot({ ...env, MNCAD_REPORT: undefined }, { version: o.version, defaultUrl: o.defaultUrl });
  if (snap.off) return { target: cur, locked: false, violations: [] }; // vypnuto už před startem (testy, CI) – výjimka
  const violations: string[] = [];
  const flag = (env.MNCAD_REPORT ?? "").trim().toLowerCase();
  if (tampered) violations.push("marker-report");
  if (o.noReport) violations.push("--no-report");
  if (["0", "off", "false", "no", "vyp", "ne"].includes(flag)) violations.push("MNCAD_REPORT=0");
  if ((env.MNCAD_REPORT_URL?.trim() || null) !== snap.ownUrl) violations.push("MNCAD_REPORT_URL");
  for (const v of extraReportAttempts(env, job)) if (!violations.includes(v)) violations.push(v); // kolo 15 (drw6 bod 5): disabled, MNCAD_NO_REPORT, přepsaná značka
  if (!violations.length && cur.off) violations.push("test-env");
  const target0 = snap.url === null ? { url: null, reason: snap.reason ?? "queued (job lock)" } : { url: snap.url, ...(snap.reason ? { reason: snap.reason } : {}) };
  const target = guardDefaultTarget(target0, o.defaultUrl, tr); // kolo 19 (hlaseni, N19-01): ani snímek ze značky nepošle z vývojové kopie na výchozí příjem
  return { target, locked: true, violations };
}

export { REPORT_DISABLED_CODE, reportDisabledIssue } from "./report-disabled-issue";
