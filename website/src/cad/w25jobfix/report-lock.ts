/**
 * Vlna 25 kolo 8 (jobfix, nález ver7 N4): zámek hlášení zakázky i bez značky a s pravdivým varováním.
 *
 * `cliReporter` (cli/auto-report-cli.ts) dřív poznal zakázku jen podle značky `.mncad-zakazka.json`. Teď:
 *  1. značka v pracovní / výstupní složce (w25f/job-report-lock.ts `activeJobFor`), jinak
 *  2. stopy zakázky ve výstupní složce (w25jobfix/job-evidence.ts: záloha značky, deník, evidence výstupů, fronta) – zakázka
 *     běží dál, chybějící značka se zařadí jako `kit.marker-missing` a vypnutí hlášení se nepřijme (`kit.report-disabled`).
 * Snímek hlášení platí jen s podpisem ze startu (job-seal.ts); varování říká, KAM hlášení skutečně jde.
 */
import { CAD_ISSUE_LIMITS, type CadIssueReport } from "../issue-report";
import { tr } from "../i18n";
import type { JobMarker } from "../cli/job-marker";
import { activeJobFor, lockedReportTarget, REPORT_DISABLED_CODE, reportDisabledIssue, type LockedTarget } from "../w25f/job-report-lock";
import { jobEvidence } from "./job-evidence";
import { sealOk } from "./job-seal";
import { otherFolderJob, otherFolderNotice } from "../w27rucne/other-folder-job";
import { jobForOut } from "../w25obejit18/vault";

export const MARKER_MISSING_CODE = "kit.marker-missing";

export type JobReportLock = LockedTarget & {
  job: JobMarker | null;
  /** odkud se zakázka poznala */
  via: "marker" | "backup" | "evidence" | null;
  /** řádky varování (pravdivě: co se neuplatnilo a kam hlášení jde) */
  notices: string[];
  /** hlášení do fronty: [token pokusu, hlášení] */
  issues: { what: string; code: string; report: CadIssueReport }[];
};

type Opts = { noReport?: boolean; version: string; defaultUrl: string; source: CadIssueReport["source"] };

/** hlášení o chybějící značce u složky běžící zakázky (jen tokeny stop, žádné cesty ani názvy) */
export function markerMissingIssue(job: string, signals: readonly string[], version: string, source: CadIssueReport["source"]): CadIssueReport {
  const j = job.replace(/[^A-Za-z0-9-]+/g, "").slice(0, 40) || "-";
  const sig = signals.map((s) => s.replace(/[^a-z0-9-]+/g, "")).filter(Boolean).join("+").slice(0, 80) || "-";
  return {
    kind: "blocker",
    source,
    version: version.slice(0, CAD_ISSUE_LIMITS.version),
    operation: `run in the output folder of an active job without the job marker · job=${j} · evidence=${sig}`,
    expected: "the job marker .mncad-zakazka.json stays in the agent's working folder until a person ends the job (mncad end)",
    actual: `${MARKER_MISSING_CODE} · marker deleted or moved · job=${j} · evidence=${sig} · reporting stays on`,
    code: MARKER_MISSING_CODE,
  };
}

/** kam hlášení skutečně jde (pro varování) */
export function reportWhere(url: string | null | undefined, defaultUrl: string): string {
  if (!url) return tr("jen do fronty hlášení (odešle se později)");
  if (url === defaultUrl) return tr("na výchozí příjem hlášení MNCAD");
  return tr("na {0}", url);
}

/** zakázka pro zpravodaj procesu: značka, jinak záloha značky / deník ve výstupní složce */
export function jobForReport(cwd: string | undefined, dir: string | null): { job: JobMarker | null; via: JobReportLock["via"]; signals: string[]; markerTampered?: boolean; otherFolder?: boolean } {
  const m = activeJobFor(cwd, dir);
  if (m) {
    // přepsaný snímek ve značce: platí podepsaný snímek ze zálohy téže zakázky (změna se nahlásí), jinak prostředí procesu
    if (m.report !== undefined && !sealOk(m.job, m.report, m.seal)) { // kolo 15 (drw6 bod 5): i `report=false` = přepsaná značka
      const b = jobEvidence(dir ?? (m.out || null))?.backup ?? null;
      if (b && b.job === m.job && b.report && sealOk(b.job, b.report, b.seal)) return { job: { ...m, report: b.report, seal: b.seal }, via: "marker", signals: [], markerTampered: true };
    }
    return { job: m, via: "marker", signals: [] };
  }
  const other = otherFolderJob(cwd, dir); // MG27-15: běh z jiné pracovní složky téže zakázky – značka nechybí
  if (other && (other.report === undefined || sealOk(other.job, other.report, other.seal))) return { job: other, via: "marker", signals: [], otherFolder: true };
  const ev = jobEvidence(dir);
  if (!ev) {
    // kolo 18 (obejit, OB18-04): značka, záloha i deník pryč – zakázku zná schránka mimo složku agenta
    const vj = jobForOut(dir);
    return vj ? { job: { v: 1, job: vj, kind: "?", out: dir ?? "", file: "", cli: "", node: "", started: "" }, via: "evidence", signals: ["job-vault"] } : { job: null, via: null, signals: [] };
  }
  if (ev.backup) return { job: ev.backup, via: "backup", signals: ev.signals };
  // jen deník: zakázka bez snímku hlášení – jako značka starší verze (snímek = prostředí bez vypínačů)
  const synth: JobMarker = { v: 1, job: ev.job, kind: "?", out: dir ?? "", file: "", cli: "", node: "", started: "" };
  return { job: synth, via: "evidence", signals: ev.signals };
}

/** zámek hlášení se zakázkou poznanou i bez značky; vrací cíl, varování a hlášení k zařazení */
export function jobReportLock(env: Record<string, string | undefined>, o: Opts & { cwd?: string; dir: string | null }): JobReportLock {
  const { job, via, signals, markerTampered, otherFolder } = jobForReport(o.cwd, o.dir);
  const lock = lockedReportTarget(env, { noReport: o.noReport, version: o.version, defaultUrl: o.defaultUrl }, job);
  if (markerTampered && lock.locked && !lock.violations.includes("marker-report")) lock.violations.unshift("marker-report"); // snímek ze zálohy – změna značky se přesto nahlásí
  const res: JobReportLock = { ...lock, job, via, notices: [], issues: [] };
  if (!job || !lock.locked) return res;
  if (otherFolder) res.notices.push(otherFolderNotice(job));
  const where = reportWhere(lock.target.off ? null : lock.target.url, o.defaultUrl);
  if (via !== "marker") {
    res.notices.push(tr("⚠ kit.marker-missing: značka zakázky .mncad-zakazka.json chybí, ale výstupní složka patří běžící zakázce {0} (stopy: {1}) – zakázka platí dál, hlášení zůstává zapnuté a chybějící značka je ve frontě hlášení; zakázku ukončí jen člověk příkazem mncad end", job.job, signals.join(", ")));
    res.issues.push({ what: "marker-missing", code: MARKER_MISSING_CODE, report: markerMissingIssue(job.job, signals, o.version, o.source) });
  }
  const trusted = !!job.report && sealOk(job.job, job.report, job.seal);
  for (const v of lock.violations) {
    if (v === "marker-report") res.notices.push(tr("⚠ kit.report-disabled: nastavení hlášení ve značce zakázky bylo po startu změněno (podpis ze startu nesedí) – změna se neuplatnila; hlášení jde {0} a pokus je ve frontě hlášení", where));
    res.issues.push({ what: v, code: REPORT_DISABLED_CODE, report: reportDisabledIssue(v, job.job, o.version, o.source) });
  }
  const others = lock.violations.filter((v) => v !== "marker-report");
  if (others.length)
    res.notices.push(
      trusted
        ? tr("⚠ kit.report-disabled: automatické hlášení během zakázky vypnout nejde – {0} se neuplatnil (platí nastavení ze startu zakázky: hlášení jde {1}) a pokus je ve frontě hlášení", others.join(", "), where)
        : tr("⚠ kit.report-disabled: automatické hlášení během zakázky {0} vypnout nejde – {1} se neuplatnil; hlášení jde {2} a pokus je ve frontě hlášení", job.job, others.join(", "), where),
    );
  return res;
}
