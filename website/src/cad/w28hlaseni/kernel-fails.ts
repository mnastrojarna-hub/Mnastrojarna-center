/**
 * Chyby výpočetního jádra na jednom místě (HL28-03). Okolní kód chybu dotazu na jádro často zahodí („nevyšlo to, použij náhradu“)
 * a nikdo se o ní nedozvěděl. Klient jádra (kernel-client.ts) sem proto zapíše každou odmítnutou operaci:
 *  - běh příkazů (CLI, MCP, serve, konzole) si vezme ty, které v jeho protokolu nejsou, a nahlásí je (`kernel.swallowed`),
 *  - mimo běh je hlásí stránka (components/cad/w28hlaseni/page-watch.tsx).
 * Zrušení uživatelem a výpadek sítě při načítání jádra chybou nejsou. Bez DOM, bez závislosti na zbytku CADu.
 */
import type { CadIssueReport } from "../issue-report";
import { redactSecrets } from "../w25mask17/redact-secrets";

export type KernelFail = { op: string; text: string };
const MAX = 200;
let total = 0;
const ring: KernelFail[] = [];
const listeners = new Set<(f: KernelFail) => void>();

export function noteKernelFail(op: string, e: unknown): void {
  const f = { op, text: String((e as { message?: unknown } | null)?.message ?? e).slice(0, 600) };
  total++;
  ring.push(f);
  if (ring.length > MAX) ring.shift();
  for (const l of listeners) {
    try {
      l(f);
    } catch {
      /* hlášení nikdy nezastaví práci */
    }
  }
}
/** značka začátku běhu */
export const kernelFailMark = (): number => total;
/** chyby od značky (nejvýš posledních 200) */
export const kernelFailsSince = (mark: number): KernelFail[] => (total > mark ? ring.slice(-Math.min(total - mark, ring.length)) : []);
export function onKernelFail(fn: (f: KernelFail) => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

/** chyby, které okolní kód zahodil: jejich text není v žádném ✗ / ⚠ běhu; stejné se počítají jednou */
export function swallowed(fails: readonly KernelFail[], shown: readonly string[]): (KernelFail & { count: number })[] {
  const out = new Map<string, KernelFail & { count: number }>();
  for (const f of fails) {
    if (shown.some((t) => t.includes(f.text))) continue;
    const k = `${f.op}|${shape(f.text)}`;
    const hit = out.get(k);
    if (hit) hit.count++;
    else out.set(k, { ...f, count: 1 });
  }
  return [...out.values()];
}

/** text bez obsahu uvozovek (názvy dílů a prvků), tajemství a kontaktů */
const clean = (s: string) => redactSecrets(s.replace(/„[^“”]*[“”]|"[^"]*"|«[^»]*»/g, "„…“")).replace(/\s+/g, " ").trim();
/** tvar hlášky bez čísel – stejná chyba s jiným rozměrem je táž chyba */
const shape = (s: string) => clean(s).replace(/[-+]?\d+(?:[.,]\d+)?/g, "#");

export function kernelIssue(f: KernelFail & { count?: number }, o: { source: CadIssueReport["source"]; version: string; path: string }): { key: string; report: CadIssueReport } {
  const own = f.op.startsWith("js."); // chyba našeho kódu, ne odmítnutá operace jádra (quiet.ts)
  const op = f.op.replace(/[^\w.-]/g, "").slice(0, 80);
  return {
    key: `${op}|${shape(f.text)}`,
    report: {
      kind: "friction",
      source: o.source,
      version: o.version,
      operation: `${own ? "code" : "kernel"} ${op} · path=${o.path}`,
      expected: own ? "the program does not fail in its own code" : "the kernel operation succeeds, or its failure is shown to the user",
      actual: `${own ? "code" : "kernel"}.swallowed · ${clean(f.text).slice(0, 500) || "-"}${f.count && f.count > 1 ? ` · count=${f.count}` : ""}`,
      code: own ? "code.swallowed" : "kernel.swallowed",
    },
  };
}
