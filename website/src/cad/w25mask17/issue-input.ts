/**
 * Vlna 25 kolo 17b (mask, VER16-HL-A): hotové hlášení od agenta (`mncad report --input report.json` / `-`) projde stejným
 * očištěním volného textu jako zádrhel `nahlásit "…"` a věty R24/A21 (`redactSentence`): osoby, firmy, adresy, telefony,
 * IČ, odkazy, e-maily a označení dílů → zástupci; kód, druh, krok a doba zůstanou beze změny.
 */
import { CAD_ISSUE_LIMITS, parseCadIssue, type CadIssueRequest } from "../issue-report";
import { redactSentence } from "../w25hlas16/redact";

export function redactIssueRequest(request: CadIssueRequest): CadIssueRequest {
  const p = request.p_report;
  const clean = (k: "operation" | "expected" | "actual") => redactSentence(p[k], [], CAD_ISSUE_LIMITS[k]) || "-";
  return parseCadIssue({ p_request_id: request.p_request_id, p_report: { ...p, operation: clean("operation"), expected: clean("expected"), actual: clean("actual") } });
}
