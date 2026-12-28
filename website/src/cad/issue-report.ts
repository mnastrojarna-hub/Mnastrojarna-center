/** Public intake for sanitized MNCAD issues. This module contains no queue or admin credential. */
import { LIVE_DEFAULT_KEY, LIVE_DEFAULT_URL } from "./live/config";
import { devCopyBlock, DEV_COPY_REASON } from "./w25hlaseni19/dev-copy-state";
import { quiet } from "./w28hlaseni/quiet";

export const CAD_ISSUE_PROJECT = LIVE_DEFAULT_URL;
export const CAD_ISSUE_PUBLISHABLE_KEY = LIVE_DEFAULT_KEY;
/**
 * Příjem hlášení na webu, ze kterého uživatel program má (public/cad/report/index.php předá hlášení databázi). Prostředí
 * agentů neznámou adresu databáze blokují jako odesílání dat na cizí server – hlášení pak nedošla.
 */
export const CAD_ISSUE_ENDPOINT = "https://www.mnastrojarna.cz/cad/report/";
/** databáze přímo – jen když web odpoví, ale hlášení nepředá */
export const CAD_ISSUE_DIRECT = `${CAD_ISSUE_PROJECT}/rest/v1/rpc/cad_agent_submit_report`;

export const CAD_ISSUE_LIMITS = {
  version: 120,
  operation: 400,
  expected: 2_000,
  actual: 2_000,
  code: 120,
  step: 1_000_000,
  duration_ms: 86_400_000,
} as const;

export type CadIssueReport = {
  kind: "bug" | "blocker" | "friction";
  source: "cli" | "browser" | "http";
  version: string;
  operation: string;
  expected: string;
  actual: string;
  code?: string;
  step?: number;
  duration_ms?: number;
};

export type CadIssueRequest = { p_request_id: string; p_report: CadIssueReport };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const allowedFields = new Set(["kind", "source", ...Object.keys(CAD_ISSUE_LIMITS)]);
const sensitiveText = /\b(?:sb_secret_[\w-]+|Bearer[ \t]+[\w.-]{12,}|eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,})\b|https?:\/\/[^\s"'<>]+#[^\s"'<>]+/i;
// eslint-disable-next-line no-control-regex
const controlCharacters = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/u;

function object(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Expected a JSON object.");
  return input as Record<string, unknown>;
}

function text(p: Record<string, unknown>, field: "version" | "operation" | "expected" | "actual" | "code"): string {
  const value = p[field];
  if (typeof value !== "string" || !value.trim() || Array.from(value).length > CAD_ISSUE_LIMITS[field]) {
    throw new Error(`${field}: expected non-empty text up to ${CAD_ISSUE_LIMITS[field]} characters.`);
  }
  if (controlCharacters.test(value)) throw new Error(`${field}: remove control characters.`);
  if (sensitiveText.test(value)) throw new Error(`${field}: remove credentials or private link fragments.`);
  return value.trim();
}

function integer(p: Record<string, unknown>, field: "step" | "duration_ms", min: number): number {
  const value = p[field];
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > CAD_ISSUE_LIMITS[field]) {
    throw new Error(`${field}: expected an integer from ${min} to ${CAD_ISSUE_LIMITS[field]}.`);
  }
  return value;
}

export function parseCadIssue(input: unknown): CadIssueRequest {
  const request = object(input);
  if (Object.keys(request).some((key) => key !== "p_request_id" && key !== "p_report")) {
    throw new Error("Use only p_request_id and p_report.");
  }
  if (typeof request.p_request_id !== "string" || !uuid.test(request.p_request_id)) {
    throw new Error("p_request_id: expected a UUID. Keep it when retrying delivery.");
  }
  const p = object(request.p_report);
  if (Object.keys(p).some((key) => !allowedFields.has(key))) throw new Error("p_report: unsupported field.");
  if (p.kind !== "bug" && p.kind !== "blocker" && p.kind !== "friction") throw new Error("kind: expected bug, blocker or friction.");
  if (p.source !== "cli" && p.source !== "browser" && p.source !== "http") throw new Error("source: expected cli, browser or http.");
  return {
    p_request_id: request.p_request_id.toLowerCase(),
    p_report: {
      kind: p.kind,
      source: p.source,
      version: text(p, "version"),
      operation: text(p, "operation"),
      expected: text(p, "expected"),
      actual: text(p, "actual"),
      ...(p.code !== undefined ? { code: text(p, "code") } : {}),
      ...(p.step !== undefined ? { step: integer(p, "step", 1) } : {}),
      ...(p.duration_ms !== undefined ? { duration_ms: integer(p, "duration_ms", 0) } : {}),
    },
  };
}

/** cíl a `fetch` odeslání: výchozí je veřejný příjem; automatické hlášení (auto-report.ts) předá místní náhradu v testech */
export type CadIssueTransport = { endpoint?: string; fetch?: typeof fetch; timeoutMs?: number };

const refusedByIntake = (r: Response): Promise<boolean> => r.clone().json().then((j: unknown) => (j as { error?: unknown } | null)?.error === "intake", (bug0) => quiet(bug0, "issue-report.refusedByIntake", false));

export async function submitCadIssue(input: CadIssueRequest, via: CadIssueTransport = {}): Promise<{ id: string }> {
  const request = parseCadIssue(input);
  const fetcher = via.fetch ?? fetch;
  // kolo 19 (hlaseni, N19-01): poslední pojistka – vývojová kopie (checkout, vitest se skutečným fetch) nikdy na výchozí příjem
  const endpoint = via.endpoint ?? CAD_ISSUE_ENDPOINT;
  if (!via.fetch && (endpoint === CAD_ISSUE_ENDPOINT || endpoint === CAD_ISSUE_DIRECT) && devCopyBlock()) throw new Error(`MNCAD ${DEV_COPY_REASON}`);
  const send = (url: string) => fetcher(url, {
    method: "POST",
    redirect: "error",
    headers: {
      apikey: CAD_ISSUE_PUBLISHABLE_KEY,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(request),
    signal: AbortSignal.timeout(via.timeoutMs ?? 12_000),
  });
  let response = await send(endpoint);
  // odmítnutí samotným příjmem ({ error: "intake" }) platí; cokoli jiného je porucha cesty přes web (chybějící skript, ochrana hostingu)
  if (endpoint === CAD_ISSUE_ENDPOINT && !response.ok && !(await refusedByIntake(response))) response = await send(CAD_ISSUE_DIRECT);
  if (!response.ok) throw new Error(`MNCAD issue intake returned HTTP ${response.status}.`);
  const receipt: unknown = await response.json();
  if (object(receipt).id !== request.p_request_id) throw new Error("MNCAD issue intake did not confirm the requested ID.");
  return { id: request.p_request_id };
}
