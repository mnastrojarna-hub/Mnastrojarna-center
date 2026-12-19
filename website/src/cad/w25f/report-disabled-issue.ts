/**
 * Vlna 25 kolo 6 (guard): hlášení `kit.report-disabled` – pokus vypnout automatické hlášení během aktivní zakázky
 * (`--no-report`, `MNCAD_REPORT=0`, změna `MNCAD_REPORT_URL`, `nahlásit vyp`). Bez závislostí na Node (sdílí ho i prohlížeč).
 */
import { CAD_ISSUE_LIMITS, type CadIssueReport } from "../issue-report";

export const REPORT_DISABLED_CODE = "kit.report-disabled";

/** hlášení o pokusu vypnout hlášení během zakázky (jen tokeny, nic z prostředí ani cest) */
export function reportDisabledIssue(what: string, job: string, version: string, source: CadIssueReport["source"]): CadIssueReport {
  const w = what.toLowerCase().replace(/[^a-z0-9._=-]+/g, "-").slice(0, 40) || "-";
  const j = job.replace(/[^A-Za-z0-9-]+/g, "").slice(0, 40) || "-";
  return {
    kind: "blocker",
    source,
    version: version.slice(0, CAD_ISSUE_LIMITS.version),
    operation: `report switch during an active job · attempt=${w} · job=${j}`,
    expected: "automatic reporting stays on for the whole MNCAD job (rule 3: report every error); only a setting made before the job start applies",
    actual: `${REPORT_DISABLED_CODE} · attempt=${w} · ignored, reporting continues with the setting from the job start`,
    code: REPORT_DISABLED_CODE,
  };
}
