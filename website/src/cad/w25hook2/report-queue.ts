/**
 * Fronta hlášení stopy hook2 (vlna 25 kolo 4): `kit.marker-overwrite` (pokus o novou zakázku přes běžící) a
 * `bypass.suspected` z kontroly výstupní složky při `mncad end`. Týž tvar a fronta jako cli/bypass-report.ts
 * (`<out>/mncad-reports.json`, bez opakování podle otisku, hned pokus o odeslání). Obsah jen kód, počty a přípony –
 * nikdy cesty, názvy souborů, dílů ani zakázek.
 */
import fs from "node:fs";
import { fingerprint } from "../auto-report";
import { cliReporter } from "../cli/auto-report-cli";
import { tr } from "../i18n";
import { CAD_ISSUE_LIMITS, type CadIssueReport } from "../issue-report";
import { noteBug } from "../w28hlaseni/quiet";

type Env = Record<string, string | undefined>;

export const MARKER_OVERWRITE = "kit.marker-overwrite";
export const BYPASS_SUSPECTED = "bypass.suspected";

const tok = (s: string) => s.toLowerCase().replace(/[^a-z0-9._,=-]+/g, "-").slice(0, 60);

export function markerOverwriteIssue(version: string, sameOut: boolean, via: "cli" | "mcp"): CadIssueReport {
  return {
    kind: "blocker",
    source: "cli",
    version: version.slice(0, CAD_ISSUE_LIMITS.version),
    operation: `job start while a job runs · path=${via}`,
    expected: "a running MNCAD job ends only by the human (mncad end); a new job never overwrites the job marker",
    actual: `${MARKER_OVERWRITE} · out=${sameOut ? "same" : "other"} · refused, marker kept`,
    code: MARKER_OVERWRITE,
  };
}

export function outForeignIssue(version: string, n: number, exts: readonly string[], step: "end" | "deliver"): CadIssueReport {
  return {
    kind: "blocker",
    source: "cli",
    version: version.slice(0, CAD_ISSUE_LIMITS.version),
    operation: `output folder scan · ${step === "end" ? "mncad end" : "předat"}`,
    expected: "every CAD / drawing file in the job output folder was written by MNCAD (record with SHA-256)",
    actual: `${BYPASS_SUSPECTED} · out.foreign files=${Math.min(n, 9999)} ext=${tok(exts.join(","))} · BLOCKED`.slice(0, CAD_ISSUE_LIMITS.actual),
    code: BYPASS_SUSPECTED,
  };
}

/** zařadí hlášení do fronty ve složce `dir` (otisk `key` – bez opakování) a zkusí odeslat; vrací řádek pro výpis */
export async function queueIssue(o: { env: Env; version: string; dir: string; issue: CadIssueReport; key: string }): Promise<string> {
  const code = o.issue.code ?? "-";
  const rep = cliReporter({ env: o.env, version: o.version, dir: o.dir, source: "cli" });
  if (!rep) return tr("automatické hlášení je vypnuté – nahlaste ručně: mncad report \"{0}\"", code);
  try {
    fs.mkdirSync(o.dir, { recursive: true });
  } catch (bug0) {
    noteBug(bug0, "report-queue.queueIssue");
    /* uložení níže selže */
  }
  const st = rep.snapshot();
  const fp = fingerprint(code, "-", o.version, o.key);
  // kolo 16 (hlas, HL16-4): zápis se sloučením pod zámkem (commit), hlášení očištěné (queueInto)
  if (st.seen[fp]) {
    st.seen[fp].count++;
    rep.commit(st);
    return tr("{0} už je ve frontě hlášení této zakázky – jen započteno", code);
  }
  st.seen[fp] = { count: 1 };
  rep.queueInto(st, fp, o.issue);
  if (!rep.commit(st)) return tr("{0} se nepodařilo zařadit do fronty hlášení – nahlaste ručně: mncad report \"{0}\"", code);
  const fresh = cliReporter({ env: o.env, version: o.version, dir: o.dir, source: "cli" })!;
  const sent = await fresh.flush(10);
  return sent ? tr("{0} nahlášeno (odesláno {1})", code, sent) : tr("{0} je ve frontě hlášení ({1} neodeslaných)", code, fresh.pending);
}
