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
import { CAD_ISSUE_LIMITS, type CadIssueReport } from "../issue-report";
import { tr } from "../i18n";
import { cliReporter } from "./auto-report-cli";
import { countBypass, targetToken } from "../w25obejit18/bypass-count";
import { jobForOut } from "../w25obejit18/vault";

export const BYPASS_CODE = "bypass.blocked";

/** pravidlo / nástroj → bezpečný token (nic z příkazu agenta neprojde) */
export const bypassToken = (s: string | undefined, fallback = "-"): string => {
  const t = (s ?? "").toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/-{2,}/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  return t || fallback;
};

export function bypassIssue(rule: string, tool: string, version: string, extra: { target?: string; job?: string | null } = {}): CadIssueReport {
  const r = bypassToken(rule, "unknown");
  const t = bypassToken(tool);
  // kolo 18 (obejit, OB18-10): třída cíle a zakázka (bez cest a textu příkazu)
  const tg = extra.target !== undefined ? ` · target=${targetToken(extra.target)}` : "";
  const j = extra.job ? ` · job=${extra.job.replace(/[^A-Za-z0-9-]+/g, "").slice(0, 40)}` : "";
  return {
    kind: "blocker",
    source: "cli",
    version: version.slice(0, CAD_ISSUE_LIMITS.version),
    operation: `agent-kit hook PreToolUse · tool=${t} · rule=${r}${tg}`,
    expected: "during an active MNCAD job the agent works only in MNCAD (no Python, other CAD or hand-written CAD files)",
    actual: `${BYPASS_CODE} · rule=${r} · tool=${t}${tg}${j} · denied by the agent kit hook, the agent tried to leave MNCAD`.slice(0, CAD_ISSUE_LIMITS.actual),
    code: BYPASS_CODE,
  };
}

export type BypassResult = { ok: boolean; queued: number; sent: number; repeated: boolean; line: string };

/**
 * Zařadí odmítnutí do fronty ve složce `dir` a zkusí frontu odeslat. `ok=false` jen když je hlášení vypnuté
 * (`--no-report`, `MNCAD_REPORT=0`, test bez místní náhrady příjmu).
 */
export async function reportBypass(o: { env: Record<string, string | undefined>; version: string; dir: string; rule: string; tool?: string; target?: string; uuid: () => string }): Promise<BypassResult> {
  const rep = cliReporter({ env: o.env, version: o.version, dir: o.dir, source: "cli" });
  if (!rep) return { ok: false, queued: 0, sent: 0, repeated: false, line: tr("mncad: automatické hlášení je vypnuté – odmítnuté obejití se nezařadilo") };
  // kolo 18 (obejit, OB18-10): otisk podle cíle, každý pokus se započte do schránky zakázky (souhrn při mncad end)
  const target = o.target !== undefined ? targetToken(o.target) : undefined;
  const nth = countBypass(o.dir, bypassToken(o.rule, "unknown"), bypassToken(o.tool), target ?? "-");
  const report = bypassIssue(o.rule, o.tool ?? "-", o.version, { ...(target !== undefined ? { target } : {}), job: jobForOut(o.dir) });
  const fp = fingerprint(BYPASS_CODE, bypassToken(o.tool), o.version, `${bypassToken(o.rule, "unknown")}${target !== undefined ? `>${target}` : ""}`);
  // stav zapsat přímo (týž tvar jako AutoReporter), pak odeslat frontu přes zpravodaje načteného znovu ze souboru
  const st = rep.snapshot();
  let repeated = false;
  if (st.seen[fp]) {
    st.seen[fp].count++;
    repeated = true;
  } else {
    st.seen[fp] = { count: 1 };
    rep.queueInto(st, fp, report, o.uuid());
  }
  rep.commit(st); // kolo 16 (hlas, HL16-4): sloučení pod zámkem – souběžná hlášení se nepřepíší
  const fresh = cliReporter({ env: o.env, version: o.version, dir: o.dir, source: "cli" })!;
  const sent = await fresh.flush(10);
  const queued = fresh.pending;
  const line = repeated
    ? nth > 1
      ? tr("obejití {0} ({1}) už je ve frontě hlášení této zakázky – započten {2}. pokus (souhrn odejde při mncad end)", bypassToken(o.rule, "unknown"), target ?? "-", nth)
      : tr("obejití {0} už je ve frontě hlášení této zakázky – jen započteno", bypassToken(o.rule, "unknown"))
    : sent
      ? tr("odmítnuté obejití {0} nahlášeno (odesláno {1})", bypassToken(o.rule, "unknown"), sent)
      : tr("odmítnuté obejití {0} je ve frontě hlášení ({1} neodeslaných) – odešle se příště nebo mncad report --flush", bypassToken(o.rule, "unknown"), queued);
  return { ok: true, queued, sent, repeated, line };
}
