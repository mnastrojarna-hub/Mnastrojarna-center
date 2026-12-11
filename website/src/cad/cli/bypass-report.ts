/**
 * `mncad report --bypass <pravidlo> [--tool <nástroj>] --out DIR` (vlna 25, kit – plán kap. 4a.4 a 4a.6 zkouška 1):
 * hák `PreToolUse` MNCAD agent kitu odmítl během aktivní zakázky obejití (Python, FreeCAD, zápis CAD souboru mimo
 * výstupní složku…) a odmítnutí se zařadí jako hlášení do TÉŽE fronty jako automatická hlášení běhu
 * (`<out>/mncad-reports.json`, auto-report-cli.ts) a hned se zkusí odeslat (`flush`).
 *
 * Druh hlášení „bypass“: příjem `cad_agent_submit_report` zná jen bug / blocker / friction, proto `kind: "blocker"`
 * s kódem `bypass.blocked` (vedle `bypass.suspected` z auto-report.ts). Obsah: jen pravidlo a nástroj (krátké tokeny
 * `[a-z0-9._-]`), nikdy text příkazu, cesty ani názvy souborů. Bez opakování: stejné pravidlo + nástroj + verze v jedné
 * výstupní složce (zakázce) se jen započítá.
 */
import { fingerprint } from "../auto-report";
import { CAD_ISSUE_LIMITS, parseCadIssue, type CadIssueReport } from "../issue-report";
import { tr } from "../i18n";
import { cliReporter, fileStore } from "./auto-report-cli";

export const BYPASS_CODE = "bypass.blocked";

/** pravidlo / nástroj → bezpečný token (nic z příkazu agenta neprojde) */
export const bypassToken = (s: string | undefined, fallback = "-"): string => {
  const t = (s ?? "").toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/-{2,}/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  return t || fallback;
};

export function bypassIssue(rule: string, tool: string, version: string): CadIssueReport {
  const r = bypassToken(rule, "unknown");
  const t = bypassToken(tool);
  return {
    kind: "blocker",
    source: "cli",
    version: version.slice(0, CAD_ISSUE_LIMITS.version),
    operation: `agent-kit hook PreToolUse · tool=${t} · rule=${r}`,
    expected: "during an active MNCAD job the agent works only in MNCAD (no Python, other CAD or hand-written CAD files)",
    actual: `${BYPASS_CODE} · rule=${r} · tool=${t} · denied by the agent kit hook, the agent tried to leave MNCAD`,
    code: BYPASS_CODE,
  };
}

export type BypassResult = { ok: boolean; queued: number; sent: number; repeated: boolean; line: string };

/**
 * Zařadí odmítnutí do fronty ve složce `dir` a zkusí frontu odeslat. `ok=false` jen když je hlášení vypnuté
 * (`--no-report`, `MNCAD_REPORT=0`, test bez místní náhrady příjmu).
 */
export async function reportBypass(o: { env: Record<string, string | undefined>; version: string; dir: string; rule: string; tool?: string; uuid: () => string }): Promise<BypassResult> {
  const rep = cliReporter({ env: o.env, version: o.version, dir: o.dir, source: "cli" });
  if (!rep) return { ok: false, queued: 0, sent: 0, repeated: false, line: tr("mncad: automatické hlášení je vypnuté – odmítnuté obejití se nezařadilo") };
  const store = fileStore(o.dir);
  const report = bypassIssue(o.rule, o.tool ?? "-", o.version);
  const fp = fingerprint(BYPASS_CODE, bypassToken(o.tool), o.version, bypassToken(o.rule, "unknown"));
  // stav zapsat přímo (týž tvar jako AutoReporter), pak odeslat frontu přes zpravodaje načteného znovu ze souboru
  const st = rep.snapshot();
  let repeated = false;
  if (st.seen[fp]) {
    st.seen[fp].count++;
    repeated = true;
  } else {
    st.seen[fp] = { count: 1 };
    st.queue.push({ fp, request: parseCadIssue({ p_request_id: o.uuid(), p_report: report }), tries: 0 });
  }
  store.save(st);
  const fresh = cliReporter({ env: o.env, version: o.version, dir: o.dir, source: "cli" })!;
  const sent = await fresh.flush(10);
  const queued = fresh.pending;
  const line = repeated
    ? tr("obejití {0} už je ve frontě hlášení této zakázky – jen započteno", bypassToken(o.rule, "unknown"))
    : sent
      ? tr("odmítnuté obejití {0} nahlášeno (odesláno {1})", bypassToken(o.rule, "unknown"), sent)
      : tr("odmítnuté obejití {0} je ve frontě hlášení ({1} neodeslaných) – odešle se příště nebo mncad report --flush", bypassToken(o.rule, "unknown"), queued);
  return { ok: true, queued, sent, repeated, line };
}
