/** neodeslaná hlášení výstupní složky (`mncad-reports.json`) pro uložený projekt – jen Node (cli/job.ts) */
import fs from "node:fs";
import path from "node:path";
import type { AutoReportState } from "../auto-report";
import type { CadIssueRequest } from "../issue-report";
import { unsentOf } from "./unsent";

export const unsentFrom = (dir: string) => (): CadIssueRequest[] => {
  try {
    return unsentOf(JSON.parse(fs.readFileSync(path.join(dir, "mncad-reports.json"), "utf8")) as AutoReportState);
  } catch {
    return []; // složka zatím nic nehlásila
  }
};
