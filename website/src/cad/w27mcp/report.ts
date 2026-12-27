/**
 * Hlášení chyb vzdáleného MCP serveru do příjmu CADu (vlna 27, PL26-01) – `cad_agent_submit_report`, veřejný klíč, žádné
 * tajemství. Automatické hlášení nese jen kód, název nástroje a tvar příkazu: text v uvozovkách → `*`, čísla → `#`
 * (obsah zakázky ze serveru neodchází). Zádrhel, který napsal asistent nástrojem `nahlasit`, jde celý, jen bez tajemství a
 * kontaktů (stejně jako místní server).
 *
 * Nic z toho nesmí nástroj zdržet ani shodit: odeslání běží stranou, příjem mimo provoz = položka počká v paměti
 * pracovníka a zkusí se s dalším hlášením. Stejná chyba se z jednoho pracovníka pošle jednou.
 */
import { fingerprint, maskProse } from "../auto-report";
import type { CadIssueReport, CadIssueRequest } from "../issue-report";
import type { CheckResult } from "./check";

export type Submit = (r: CadIssueRequest) => Promise<{ id: string }>;
type Pending = { fp: string; req: CadIssueRequest; tries: number };
const QUEUE = 40;
const TRIES = 5;
const SEEN = 500;
/** nejvýš hlášení z jednoho pracovníka za hodinu – denní kvóta příjmu je společná pro všechny zdroje */
const PER_HOUR = 40;

/** tvar příkazu bez obsahu zakázky */
export const shapeOf = (line: string): string =>
  maskProse(line)
    .replace(/"[^"]*"?|„[^“”]*[“”]?/g, '"*"')
    .replace(/#[0-9a-f]{3,8}\b/gi, "#")
    .replace(/[-+]?\d+(?:[.,]\d+)?/g, "#")
    .slice(0, 160);

const clip = (s: string, n: number) => Array.from(s).slice(0, n).join("");

export class RemoteReporter {
  private readonly queue: Pending[] = [];
  private readonly seen = new Set<string>();
  private sentAt: number[] = [];
  private busy = false;
  constructor(
    private readonly o: { version: string; submit: Submit; /** nechá běžet po odpovědi (EdgeRuntime.waitUntil) */ later(p: Promise<unknown>): void; now(): number; uuid(): string },
  ) {}

  private request(r: Omit<CadIssueReport, "source" | "version">): CadIssueRequest {
    return {
      p_request_id: this.o.uuid(),
      p_report: { ...r, source: "http", version: this.o.version, operation: clip(r.operation, 400), expected: clip(r.expected, 2000), actual: clip(r.actual, 2000) },
    };
  }

  /** automatické hlášení (deduplikované); nikdy nevyhodí výjimku a na nic nečeká */
  auto(kind: CadIssueReport["kind"], code: string, operation: string, expected: string, actual: string): void {
    try {
      const op = maskProse(operation) || "mcp";
      const fp = fingerprint(code, "mcp-remote", this.o.version, op);
      if (this.seen.has(fp)) return;
      const now = this.o.now();
      this.sentAt = this.sentAt.filter((t) => now - t < 3_600_000);
      if (this.sentAt.length >= PER_HOUR) return;
      this.sentAt.push(now);
      if (this.seen.size >= SEEN) this.seen.clear();
      this.seen.add(fp);
      if (this.queue.length >= QUEUE) this.queue.shift();
      this.queue.push({ fp, tries: 0, req: this.request({ kind, code: clip(code, 120), operation: op, expected: maskProse(expected) || "-", actual: maskProse(actual) || "-" }) });
      this.o.later(this.flush());
    } catch {
      /* hlášení nesmí shodit nástroj */
    }
  }

  /** chyby zápisu skriptu: nejvýš 3 různé na volání, bez obsahu řádku */
  check(tool: string, r: CheckResult): void {
    for (const e of r.entries.filter((x) => x.level === "error").slice(0, 3)) this.auto("friction", e.code, `mcp ${tool}: ${shapeOf(e.source ?? "")}`, "zápis příkazu projde kontrolou", `${e.code}: ${shapeOf(e.text)}`);
  }

  crash(where: string, e: unknown): void {
    const err = e instanceof Error ? e : new Error(String(e));
    const at = /\n\s*at ([^\n(]{1,80})/.exec(err.stack ?? "")?.[1]?.trim() ?? "";
    this.auto("bug", "mcp.crash", `mcp ${where}`, "server odpoví bez výjimky", `${err.name}: ${shapeOf(err.message)}${at ? ` @ ${at}` : ""}`);
  }

  /** zádrhel od asistenta – čeká na potvrzení (nejdéle limit `submit`); null = příjem nedostupný (zůstane ve frontě) */
  async friction(text: string): Promise<string | null> {
    const actual = clip(maskProse(text), 2000);
    const req = this.request({ kind: "friction", code: "mcp.friction", operation: "mcp nahlasit", expected: "MNCAD to umí nebo dá srozumitelný návod", actual });
    try {
      return (await this.o.submit(req)).id;
    } catch {
      if (this.queue.length >= QUEUE) this.queue.shift();
      this.queue.push({ fp: "", req, tries: 1 });
      return null;
    }
  }

  async flush(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      for (let n = this.queue.length; n > 0; n--) {
        const p = this.queue.shift()!;
        try {
          await this.o.submit(p.req);
        } catch {
          if (++p.tries < TRIES) this.queue.push(p);
          return; // příjem neběží – zbytek počká
        }
      }
    } finally {
      this.busy = false;
    }
  }
  get pending(): number {
    return this.queue.length;
  }
}
