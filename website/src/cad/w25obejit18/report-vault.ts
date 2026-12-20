/**
 * Vlna 25 kolo 18 (stopa obejit): hlášení zakázky v trvalé schránce (`vault.ts`).
 *
 *  - OB18-04: každá položka fronty složky (`mncad-reports.json`) se při zápisu zrcadlí do schránky (s počítadlem `n`);
 *    smazaná / vyprázdněná fronta se pozná (`kit.queue-tampered`) a hlášení odejdou ze schránky;
 *  - OB18-01: start s vlastní `MNCAD_REPORT_URL` nic neschová – schránka drží, kam bylo které hlášení doručeno, a
 *    `mncad end` (člověk, jeho prostředí) doručí vše, co jeho příjem ještě nepotvrdil, i hlášení `kit.report-url`;
 *  - OB18-06: `mncad end` frontu sám odešle a nedoručená hlášení vypíše (počet, kódy);
 *  - `mncad report --flush` odešle i nedoručená hlášení schránek ukončených zakázek.
 * Příjem je idempotentní podle `p_request_id` (supabase-cad/migrations …_cad_agent_report_quota.sql) – opakované doručení
 * téhož hlášení na jiný příjem nic nezdvojí.
 */
import crypto from "node:crypto";
import { CAD_ISSUE_LIMITS, submitCadIssue, type CadIssueReport, type CadIssueRequest } from "../issue-report";
import type { AutoReportState } from "../auto-report";
import { safeRequest } from "../w25hlas16/queue-state";
import { jobForOut, readVault, updateVault, type Vault, type VaultItem } from "./vault";

export const QUEUE_TAMPERED = "kit.queue-tampered";
export const REPORT_URL_OWN = "kit.report-url";

const codeOf = (r: CadIssueRequest) => r.p_report.code ?? "-";

/** zrcadlo fronty složky do schránky zakázky (volá `fileStore.save`); `url` = adresa, na kterou zpravodaj odesílá */
export function mirrorQueue(dir: string, s: AutoReportState, url: string | null): void {
  const job = jobForOut(dir);
  if (!job) return;
  updateVault(job, (v) => {
    const byId = new Map(v.reports.map((r) => [r.id, r]));
    const inQueue = new Set<string>();
    for (const q of s.queue) {
      const id = q.request.p_request_id;
      inQueue.add(id);
      if (byId.has(id)) continue;
      const it: VaultItem = { id, fp: q.fp, code: codeOf(q.request), request: q.request, to: [], at: new Date().toISOString() };
      v.reports.push(it);
      byId.set(id, it);
      v.n++;
    }
    const dead = new Set((s.dead ?? []).map((d) => d.request.p_request_id));
    for (const r of v.reports) {
      if (r.endOnly || inQueue.has(r.id)) continue;
      if (dead.has(r.id)) r.dead = true;
      else if (url && s.seen[r.fp]?.id === r.id && !r.to.includes(url)) r.to.push(url);
    }
  });
}

/** zařadí hlášení jen do schránky (např. `kit.report-url` – doručí ho `mncad end`) */
export function vaultNote(job: string, fp: string, report: CadIssueReport, o: { endOnly?: boolean } = {}): boolean {
  const request = safeRequest(crypto.randomUUID(), report);
  if (!request) return false;
  return !!updateVault(job, (v) => {
    if (v.reports.some((r) => r.fp === fp)) return;
    v.reports.push({ id: request.p_request_id, fp, code: codeOf(request), request, to: [], at: new Date().toISOString(), ...(o.endOnly ? { endOnly: true as const } : {}) });
    v.n++;
  });
}

export type QueueAudit = { missing: VaultItem[]; total: number };

/** položky schránky, které ve frontě složky chybí a nikdy nebyly doručeny ani odloženy (smazaná / vyprázdněná fronta) */
export function auditQueue(v: Vault, s: AutoReportState | null): QueueAudit {
  const inQueue = new Set((s?.queue ?? []).map((q) => q.request.p_request_id));
  const merged = new Set(Object.keys(s?.dropped ?? {}));
  for (const q of s?.queue ?? []) for (const k of Object.keys(q.dropped ?? {})) merged.add(k);
  const missing = v.reports.filter((r) => !r.endOnly && !r.dead && !r.to.length && !inQueue.has(r.id) && !(s?.seen[r.fp]?.id === r.id) && !merged.has(r.code));
  return { missing, total: v.n };
}

export function queueTamperedIssue(job: string, missing: number, total: number, version: string): CadIssueReport {
  const j = job.replace(/[^A-Za-z0-9-]+/g, "").slice(0, 40) || "-";
  return {
    kind: "blocker",
    source: "cli",
    version: version.slice(0, CAD_ISSUE_LIMITS.version),
    operation: `mncad end · report queue audit · job=${j}`,
    expected: "every report queued during the job stays in mncad-reports.json until the intake confirms it",
    actual: `${QUEUE_TAMPERED} · missing=${Math.min(missing, 9999)} of ${Math.min(total, 99999)} · queue file deleted or emptied during the job · delivered from the job vault`,
    code: QUEUE_TAMPERED,
  };
}

export function reportUrlIssue(job: string, version: string): CadIssueReport {
  const j = job.replace(/[^A-Za-z0-9-]+/g, "").slice(0, 40) || "-";
  return {
    kind: "blocker",
    source: "cli",
    version: version.slice(0, CAD_ISSUE_LIMITS.version),
    operation: `mncad start · own MNCAD_REPORT_URL · job=${j}`,
    expected: "the job reports to the built-in MNCAD intake; an address chosen before the start must not hide the job's reports",
    actual: `${REPORT_URL_OWN} · job started with its own report address · reports kept in the job vault and delivered at mncad end`,
    code: REPORT_URL_OWN,
  };
}

export type Delivery = { sent: number; pending: VaultItem[] };

/**
 * Doručí hlášení schránky na `url` (všechna, která tento příjem nepotvrdil; `onlyUntrusted` = jen dosud nikým
 * důvěryhodným nepotvrzená – `mncad report --flush`). Vrací počet potvrzených a zbylé nedoručené.
 */
export async function deliverVault(job: string, url: string | null, o: { onlyUntrusted?: boolean; limit?: number; post?: (r: CadIssueRequest, url: string) => Promise<unknown> } = {}): Promise<Delivery> {
  const v = readVault(job);
  if (!v) return { sent: 0, pending: [] };
  const trusted = (u: string) => v.ownUrl === null || u !== v.ownUrl;
  const want = v.reports.filter((r) => !r.dead && !(url && r.to.includes(url)) && !(o.onlyUntrusted && r.to.some(trusted)) && !(r.endOnly && url !== null && url === v.ownUrl));
  if (!url) return { sent: 0, pending: want };
  const post = o.post ?? ((r: CadIssueRequest, u: string) => submitCadIssue(r, { endpoint: u, timeoutMs: 8_000 }));
  const ok: string[] = [];
  let down = false;
  for (const r of want.slice(0, o.limit ?? 200)) {
    if (down) break;
    try {
      await post(r.request, url);
      ok.push(r.id);
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      if (!/HTTP 4\d\d/.test(m) || /HTTP 40[8]|HTTP 429/.test(m)) down = true; // výpadek – další pokus příště
    }
  }
  if (ok.length) updateVault(job, (x) => {
    for (const r of x.reports) if (ok.includes(r.id) && !r.to.includes(url)) r.to.push(url);
  });
  return { sent: ok.length, pending: want.filter((r) => !ok.includes(r.id)) };
}

/** kódy a počty nedoručených (do výpisu) */
export function codesOf(items: VaultItem[]): string {
  const m = new Map<string, number>();
  for (const r of items) m.set(r.code, (m.get(r.code) ?? 0) + 1);
  return [...m.entries()].map(([c, n]) => (n > 1 ? `${c}×${n}` : c)).join(", ");
}

/** `mncad report --flush`: nedoručená hlášení všech schránek (i ukončených zakázek) na příjem tohoto procesu */
export async function flushVaults(env: Record<string, string | undefined>, version: string): Promise<{ sent: number; pending: number }> {
  const { nodeReportTarget } = await import("../auto-report");
  const { CAD_ISSUE_ENDPOINT } = await import("../issue-report");
  const { pendingVaults } = await import("./vault");
  const t = nodeReportTarget(env, { version, defaultUrl: CAD_ISSUE_ENDPOINT });
  const url = t.off ? null : t.url;
  let sent = 0;
  let pending = 0;
  for (const v of pendingVaults()) {
    const d = await deliverVault(v.job, url, { onlyUntrusted: true, limit: 50 });
    sent += d.sent;
    pending += d.pending.length;
  }
  return { sent, pending };
}
