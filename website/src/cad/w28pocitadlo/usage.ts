/**
 * Počítadlo skutečného používání (PO28): jednou za den a místo řekne webu „tady někdo opravdu kreslil“.
 * Odchází jen dvojice kdo + čím; žádný dokument, název, verze ani otisk počítače. Selhání nikdy nic nezdrží ani nezastaví.
 */
import type { RunReport } from "../engine/protocol-types";

export const USAGE_ENDPOINT = "https://www.mnastrojarna.cz/cad/pocitadlo/";
export type UsageWho = "clovek" | "agent";
export type UsageVia = "prohlizec" | "cli" | "mcp";

export const usageDay = (now = new Date()): string => now.toISOString().slice(0, 10);

/** běh textem něco opravdu udělal: aspoň jeden přijatý příkaz a dokument nebo soubor */
export const drewSomething = (r: Pick<RunReport, "counts" | "docs" | "files">): boolean => r.counts.ok > 0 && (r.docs.length > 0 || r.files.length > 0);

export async function sendUsage(who: UsageWho, via: UsageVia, url = USAGE_ENDPOINT, timeoutMs = 1_500): Promise<boolean> {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kdo: who, cim: via }), credentials: "omit", referrerPolicy: "no-referrer", keepalive: true, signal: AbortSignal.timeout(timeoutMs) });
  return r.status === 204;
}
