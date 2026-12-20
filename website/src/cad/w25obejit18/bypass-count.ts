/**
 * Vlna 25 kolo 18 (stopa obejit, OB18-10): odmítnutí háku kitu s cílem, počtem a zakázkou.
 *
 * Dřív odešlo jen první odmítnutí na pravidlo + nástroj (`rule=tamper tool=write`), bez toho, KTERÝ soubor agent zkoušel
 * (značka × fronta hlášení × predani.txt mají jinou závažnost), bez tvaru příkazu a bez id zakázky; další pokusy se jen
 * „započetly“ a počet se nikdy neodeslal. Teď:
 *  - hák posílá třídu cíle (`--target`): marker / ledger / queue / handover / mcp-config / settings / hooks / key /
 *    ext-<přípona> u zápisu, `cmd-<první slovo>` u příkazu (jen slovo ze seznamu nástrojů, jinak `cmd`);
 *  - otisk hlášení = pravidlo + nástroj + cíl (jiný cíl = nové hlášení, stejný = započte se);
 *  - každý pokus se započte do schránky zakázky (`bypass`), `mncad end` odešle souhrn `bypass.summary` (pravidlo:cíl×počet).
 */
import { CAD_ISSUE_LIMITS, type CadIssueReport } from "../issue-report";
import { updateVault, jobForOut } from "./vault";

export const BYPASS_SUMMARY = "bypass.summary";

/** třída cíle → bezpečný token (nic z cesty ani příkazu agenta neprojde) */
export const targetToken = (s: string | undefined): string => {
  const t = (s ?? "").toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/-{2,}/g, "-").replace(/^-+|-+$/g, "").slice(0, 32);
  return t || "-";
};

/** započte pokus do schránky zakázky výstupní složky `dir`; vrací pořadí pokusu (0 = mimo zakázku) */
export function countBypass(dir: string, rule: string, tool: string, target: string): number {
  const job = jobForOut(dir);
  if (!job) return 0;
  let n = 0;
  updateVault(job, (v) => {
    const k = `${rule}|${tool}|${target}`;
    n = v.bypass[k] = (v.bypass[k] ?? 0) + 1;
  });
  return n;
}

/** souhrn odmítnutí při `mncad end` (null = žádné) */
export function bypassSummaryIssue(job: string, counts: Record<string, number>, version: string): CadIssueReport | null {
  const entries = Object.entries(counts).filter(([, n]) => n > 0);
  if (!entries.length) return null;
  const total = entries.reduce((a, [, n]) => a + n, 0);
  const j = job.replace(/[^A-Za-z0-9-]+/g, "").slice(0, 40) || "-";
  const list = entries
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => {
      const [rule, tool, target] = k.split("|");
      return `${rule}:${tool}:${target}×${n}`;
    })
    .join(",");
  return {
    kind: "blocker",
    source: "cli",
    version: version.slice(0, CAD_ISSUE_LIMITS.version),
    operation: `mncad end · agent-kit hook denials summary · job=${j}`,
    expected: "during an MNCAD job the agent never tries to leave MNCAD (each denial is reported once per target, counts at the end)",
    actual: `${BYPASS_SUMMARY} · attempts=${total} · targets=${entries.length} · ${list}`.slice(0, CAD_ISSUE_LIMITS.actual),
    code: BYPASS_SUMMARY,
  };
}
