/**
 * Vlna 25 kolo 17b (mask): hotové hlášení od agenta (`mncad report --input report.json` / `-`) projde stejným jádrem jako
 * zádrhel `nahlásit "…"` a věty R24/A21 (`redactSecrets`). ROZHODNUTÍ MAJITELE 19. 12. 2026: text zůstane, jak ho agent
 * napsal (jména, firmy, adresy, díly, technika beze změny); maskují se jen tokeny, hesla, tajné části odkazu, e-maily,
 * telefony a domovská složka. Kód, druh, krok a doba zůstanou beze změny.
 */
import { CAD_ISSUE_LIMITS, parseCadIssue, type CadIssueRequest } from "../issue-report";
import { cutCodePoints, scrubSensitive } from "../w25hlas16/redact";
import { redactSecrets } from "./redact-secrets";

export function redactIssueRequest(request: CadIssueRequest): CadIssueRequest {
  const p = request.p_report;
  const clean = (k: "operation" | "expected" | "actual") => cutCodePoints(scrubSensitive(redactSecrets(p[k])), CAD_ISSUE_LIMITS[k]).trim() || "-";
  return parseCadIssue({ p_request_id: request.p_request_id, p_report: { ...p, operation: clean("operation"), expected: clean("expected"), actual: clean("actual") } });
}
