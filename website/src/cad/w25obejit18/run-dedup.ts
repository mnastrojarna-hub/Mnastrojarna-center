/**
 * Vlna 25 kolo 18 (stopa obejit, AG1-17 z fronty): opakované ⚠ téhož kódu v JEDNOM běhu (např. `handover.unsourced`
 * u každé hodnoty předání – fronta dostala desítky hlášení z jednoho běhu) se sloučí do jednoho hlášení s počtem.
 * Unikátní závady se neztratí: hlášení nese počet, seznam kroků a VŠECHNY odlišné (maskované) popisy, dokud se vejdou
 * (zbytek „+K dalších“). Chyby ✗, STOP, přerušení a zádrhele se neslučují – každá zůstává samostatná.
 * Izomorfní (CLI i prohlížeč), bez Node API.
 */
import { CAD_ISSUE_LIMITS, type CadIssueReport } from "../issue-report";

type Cand = { fp: string; report: CadIssueReport; trigger: "error" | "warn" | "stop" | "interrupt" | "friction" | "bypass" };

/** odlišná část popisu (za kódem, bez stavu modelu a typu prvku) */
const detailOf = (actual: string, code: string): string =>
  actual
    .replace(/^⚠\s*/, "")
    .replace(code, "")
    .split(" · feature=")[0]
    .replace(/^\s*·\s*/, "")
    .trim();

export function groupRepeatedWarnings(cands: Cand[], fpOf: (code: string, steps: string) => string): Cand[] {
  const groups = new Map<string, Cand[]>();
  for (const c of cands) if (c.trigger === "warn" && c.report.code) groups.set(c.report.code, [...(groups.get(c.report.code) ?? []), c]);
  const merged = new Map<string, Cand>();
  for (const [code, g] of groups) {
    if (g.length < 2) continue;
    const steps = [...new Set(g.map((c) => c.report.step).filter((s): s is number => typeof s === "number"))].sort((a, b) => a - b);
    const details = [...new Set(g.map((c) => detailOf(c.report.actual, code)).filter(Boolean))];
    const first = g[0].report;
    const tail = ` · feature=${first.actual.split(" · feature=")[1] ?? "-"}`;
    let body = `⚠ ${code} · count=${g.length} · distinct=${details.length} · steps=${steps.map((s) => `L${s}`).join(",") || "-"}`;
    let shown = 0;
    for (const d of details) {
      const next = `${body} · [${shown + 1}] ${d}`;
      if (Array.from(next + tail).length > CAD_ISSUE_LIMITS.actual - 40) break;
      body = next;
      shown++;
    }
    if (shown < details.length) body += ` · +${details.length - shown} more`;
    merged.set(code, {
      fp: fpOf(code, steps.join(",")),
      trigger: "warn",
      report: { ...first, actual: (body + tail).slice(0, CAD_ISSUE_LIMITS.actual), ...(steps.length ? { step: steps[0] } : {}) },
    });
  }
  if (!merged.size) return cands;
  const out: Cand[] = [];
  const done = new Set<string>();
  for (const c of cands) {
    const code = c.report.code ?? "";
    if (c.trigger === "warn" && merged.has(code)) {
      if (!done.has(code)) out.push(merged.get(code)!);
      done.add(code);
    } else out.push(c);
  }
  return out;
}
