/**
 * Vlna 26 (Q26-09): stavy verdiktu nejsou závady MNCADu.
 *
 * `handover.unsourced` (K POTVRZENÍ), `handover.blocked` (BLOKOVÁNO s otevřenými body), `job.active` (zakázka už běží)
 * a `drawing.asm-incomplete` (list sestavy čeká na výkresy dílů) říkají agentovi, v jakém stavu zakázka je – MNCAD se
 * choval správně. Do fronty přesto šly jako samostatná hlášení friction / blocker za každou zakázku (přes 350 z 825)
 * a skutečné závady v nich zapadly.
 *
 * Teď: kandidáti těchto kódů se z hlášení běhu vyjmou a nahradí je JEDEN souhrn `report.verdict-summary` (friction,
 * příjem jiný druh než bug / blocker / friction nepřijme – schéma databáze se nemění) za relaci (CLI: výstupní složka,
 * prohlížeč: úložiště stránky) a den. Nese jen počty podle kódu, žádný text verdiktu (rozměry, názvy, otevřené body
 * zůstávají v protokolu agenta a v deníku zakázky). Řádek operace je u všech zakázek stejný, takže příjem souhrny z různých
 * výstupních složek počítá pod jedním otiskem (kind, version, source, code, operation – denní strop otisku).
 *
 * Beze změny zůstává: podezření na obejití (i po verdiktu ✗ – selhání se dál eviduje), každé jiné ✗ / ⚠ / STOP, pády,
 * zádrhel agenta, kontroly zadání (`handover.brief-mismatch` a ostatní `handover.*` mimo dva kódy výše).
 * Vlna 27: stejně se sčítají VÝSLEDKY KONTROL, o které si uživatel sám řekl (`clash.real`, `clash.clearance`,
 * `compare.mismatch`): průnik v jeho sestavě nebo rozdíl proti jeho výkresu není závada MNCADu → jeden souhrn
 * `report.results-summary`. Neurčený výsledek (`clash.uncertain`, `clash.undetermined`), selhaná operace a každá chyba výpočtu
 * jdou dál jednotlivě; podezření, že kontrola mluví špatně, hlásí agent řádkem `nahlásit "…"`.
 * Izomorfní, bez Node API.
 */
import { CAD_ISSUE_LIMITS, type CadIssueReport } from "../issue-report";

export const VERDICT_CODES: ReadonlySet<string> = new Set(["handover.unsourced", "handover.blocked", "job.active", "drawing.asm-incomplete"]);
export const VERDICT_SUMMARY_CODE = "report.verdict-summary";
export const RESULT_CODES: ReadonlySet<string> = new Set(["clash.real", "clash.clearance", "compare.mismatch"]);
export const RESULT_SUMMARY_CODE = "report.results-summary";
export const SUMMARY_CODES: ReadonlySet<string> = new Set([VERDICT_SUMMARY_CODE, RESULT_SUMMARY_CODE]);
type Group = { codes: ReadonlySet<string>; code: string; operation: string; head: string; expected: string };
const VERDICTS: Group = {
  codes: VERDICT_CODES,
  code: VERDICT_SUMMARY_CODE,
  operation: "verdict summary",
  head: "verdict states of the job (not defects)",
  expected: "auto-report: verdict states (K POTVRZENÍ, BLOKOVÁNO, job already running, assembly sheet waiting for part drawings) are counted once per session and day, not filed per job",
};
const RESULTS: Group = {
  codes: RESULT_CODES,
  code: RESULT_SUMMARY_CODE,
  operation: "check results summary",
  head: "results of requested checks (not defects)",
  expected: "auto-report: results of checks the user asked for (interference, minimum clearance, comparison with a drawing) are counted once per day; failed calculations are still filed one by one",
};

type Cand = { fp: string; report: CadIssueReport; trigger: "error" | "warn" | "stop" | "interrupt" | "friction" | "bypass" };
export type VerdictCtx = { version: string; source: CadIssueReport["source"]; path: string; day: string; ms: number; fingerprint: (code: string, feature: string, version: string, maskedCommand: string) => string };

/** dnešní den `RRRR-MM-DD` (UTC – stejně počítá den příjem) */
export const utcDay = (now: Date = new Date()): string => now.toISOString().slice(0, 10);

/** počet výskytů kandidáta: `count=N` sloučených ⚠ / ✗, jinak 1 */
const countOf = (actual: string): number => Math.max(1, Number(/ · (?:group )?count=(\d+)/.exec(actual)?.[1] ?? 1) || 1);

/**
 * Rozdělí kandidáty běhu: `rest` = vše mimo kódy verdiktu (beze změny, ve stejném pořadí), `summary` = jeden souhrn stavů
 * verdiktu běhu (null, když běh žádný nemá). Otisk souhrnu = verze + den → v relaci jednou denně, dál se jen počítá.
 * `results` = stejný souhrn výsledků vyžádaných kontrol (vlna 27).
 */
export function splitVerdicts<C extends Cand>(cands: readonly C[], ctx: VerdictCtx): { rest: C[]; summary: Cand | null; results: Cand | null } {
  const v = splitGroup(cands, ctx, VERDICTS);
  const r = splitGroup(v.rest, ctx, RESULTS);
  return { rest: r.rest, summary: v.summary, results: r.summary };
}

function splitGroup<C extends Cand>(cands: readonly C[], ctx: VerdictCtx, g: Group): { rest: C[]; summary: Cand | null } {
  const rest: C[] = [];
  const counts = new Map<string, { n: number; stop: boolean; error: boolean }>();
  for (const c of cands) {
    const code = c.report.code ?? "";
    if (!g.codes.has(code) || c.trigger === "bypass" || c.trigger === "friction" || c.trigger === "interrupt") {
      rest.push(c);
      continue;
    }
    const x = counts.get(code) ?? { n: 0, stop: false, error: false };
    x.n += countOf(c.report.actual);
    x.stop ||= c.trigger === "stop";
    x.error ||= c.trigger === "error" || c.report.actual.startsWith("✗");
    counts.set(code, x);
  }
  if (!counts.size) return { rest, summary: null };
  const parts = [...counts].sort(([a], [b]) => (a < b ? -1 : 1)).map(([code, x]) => `${code}×${x.n}${x.stop ? " STOP" : x.error ? " ✗" : " ⚠"}`);
  const actual = `${g.head} · ${parts.join(" · ")} · day=${ctx.day}`;
  const report: CadIssueReport = {
    kind: "friction",
    source: ctx.source,
    version: ctx.version,
    operation: `${g.operation} · path=${ctx.path}`,
    expected: g.expected,
    actual: actual.slice(0, CAD_ISSUE_LIMITS.actual),
    code: g.code,
    duration_ms: Math.max(0, Math.min(Math.round(ctx.ms), CAD_ISSUE_LIMITS.duration_ms)),
  };
  // spouštěč „warn“: v přísném běhu se verdikt počítá mezi hlášené, jakmile má souhrn potvrzené ID (NEHLÁŠENO)
  // den písmeny: otisk čísla normalizuje na „#“ (dva dny by splynuly)
  const dayKey = ctx.day.replace(/\d/g, (d) => "abcdefghij"[Number(d)]);
  return { rest, summary: { fp: ctx.fingerprint(g.code, "-", ctx.version, dayKey), report, trigger: "warn" } };
}
