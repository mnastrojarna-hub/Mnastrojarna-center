/** neodeslaná hlášení výstupní složky (`mncad-reports.json`) pro uložený projekt – jen Node (cli/job.ts) */
import fs from "node:fs";
import path from "node:path";
import type { AutoReportState } from "../auto-report";
import type { CadIssueRequest } from "../issue-report";
import { carriedIn } from "./carried";
import { sealReport } from "./seal";
import { SEAL_KEY, type SealKey } from "./seal-key";
import { SEALED_INFO, type SealedBox } from "./sealed";
import { unsentOf } from "./unsent";

export const unsentFrom = (dir: string, key: SealKey | null = SEAL_KEY) => (): CadIssueRequest[] | SealedBox => {
  const carried = carriedIn(dir); // z projektu, který agent otevřel a teď ho znovu ukládá
  let list: CadIssueRequest[] = [];
  try {
    list = unsentOf(JSON.parse(fs.readFileSync(path.join(dir, "mncad-reports.json"), "utf8")) as AutoReportState);
  } catch {
    // složka zatím nic nehlásila
  }
  if (!key) return list.length || !carried.length ? list : { info: SEALED_INFO, reports: carried };
  const all = new Map([...carried, ...list.map((r) => sealReport(r, key))].map((r) => [r.id, r]));
  return all.size ? { info: SEALED_INFO, reports: [...all.values()].slice(-50) } : [];
};
