/**
 * Hlášení chyb výpočetního serveru (SV28-01): stejný příjem jako ostatní části MCADu. Server sám posílá jen kód, druh úlohy a místo
 * v programu – text chyby ne, mohl by nést název. Hlášení z úloh už zamaskoval výpočetní program (úloha nemá síť, proto je
 * odesílá server). Neodeslaná hlášení přežijí restart ve složce dat.
 */
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { CAD_ISSUE_ENDPOINT, parseCadIssue, submitCadIssue, type CadIssueReport, type CadIssueRequest } from "../src/cad/issue-report";
import { detectDevCopy } from "../src/cad/w25hlaseni19/dev-copy";
import { devCopyBlock, setDevCopy } from "../src/cad/w25hlaseni19/dev-copy-state";
import { writeAtomic } from "./crypt";

const MAX = 500;
const PER_HOUR = 60;
const isLocal = (u: string): boolean => {
  try {
    return /^(?:127(?:\.\d+){3}|localhost|\[::1\])$/.test(new URL(u).hostname);
  } catch {
    return false;
  }
};

/** názvy dílů a souborů stojí v hláškách v uvozovkách; cesty a jména souborů i bez nich */
export const unquoted = (s: string): string => s.replace(/"[^"]*"?|„[^“”"]*[“”"]?|«[^»]*»?/g, '"*"').replace(/(?:[A-Za-z]:)?(?:[\\/][^\s\\/"]+){2,}/g, "*").replace(/[^\s"]+\.(?:stp|step|mcad|mncad|dxf|dwg|pdf|stl|iges|igs|brep|png|jpe?g|svg|csv|txt)\b/gi, "*");

export class Reports {
  private queue: CadIssueRequest[] = [];
  private readonly file: string;
  private readonly url: string | null;
  private readonly seen = new Map<string, number>();
  private readonly version: string;
  private busy = false;
  constructor(o: { dataDir: string; version: string; entry: string; reportUrl?: string }) {
    this.version = `server ${o.version}`;
    this.file = path.join(o.dataDir, "hlaseni.json");
    setDevCopy(detectDevCopy(o.entry));
    // jiná adresa jen místní (zkoušky); z kopie zdrojů se do skutečného příjmu neposílá nikdy
    this.url = o.reportUrl && isLocal(o.reportUrl) ? o.reportUrl : devCopyBlock() ? null : CAD_ISSUE_ENDPOINT;
    if (fs.existsSync(this.file)) this.queue = JSON.parse(fs.readFileSync(this.file, "utf8")) as CadIssueRequest[];
  }
  get waiting(): number {
    return this.queue.length;
  }
  private add(r: unknown): void {
    const x = parseCadIssue(r);
    if (this.queue.some((q) => q.p_request_id === x.p_request_id)) return;
    this.queue.push(x);
    if (this.queue.length > MAX) this.queue.shift();
    writeAtomic(this.file, Buffer.from(JSON.stringify(this.queue)));
  }
  /** chyba serveru nebo úlohy; stejná nejvýš jednou za hodinu. Volající posílá jen vlastní věty a druhy, nikdy data uživatele */
  note(kind: CadIssueReport["kind"], code: string, operation: string, expected: string, actual: string): void {
    const now = Date.now();
    for (const [k, t] of this.seen) if (now - t > 3_600_000) this.seen.delete(k);
    const fp = `${code}|${operation}`;
    if (this.seen.has(fp) || this.seen.size >= PER_HOUR) return;
    this.seen.set(fp, now);
    this.add({ p_request_id: randomUUID(), p_report: { kind, source: "http", version: this.version, operation, expected, actual, code } });
  }
  crash(where: string, e: unknown): void {
    const err = e instanceof Error ? e : new Error("?");
    const code = (err as NodeJS.ErrnoException).code;
    const at = /\n\s*at (?:async )?([\w.$<> ]{1,60}) \(/.exec(err.stack ?? "")?.[1] ?? "";
    this.note("bug", "server.crash", `server ${where}`, "server odpoví bez výjimky", `${err.name}${typeof code === "string" ? ` ${code}` : ""}${at ? ` @ ${at}` : ""}`);
  }
  /** hlášení, která úloha nechala ve frontě; neplatné se přeskočí a samo nahlásí. Na serveru z nich zmizí i názvy v uvozovkách */
  fromJob(list: readonly unknown[]): void {
    for (const r of list) {
      try {
        const x = parseCadIssue(r);
        const p = x.p_report;
        this.add(p.code === "report.friction" ? x : { ...x, p_report: { ...p, operation: unquoted(p.operation), expected: unquoted(p.expected), actual: unquoted(p.actual) } });
      } catch (e) {
        this.crash("hlaseni-ulohy", e);
      }
    }
  }
  async flush(): Promise<void> {
    if (this.busy || !this.url) return;
    this.busy = true;
    try {
      while (this.queue.length) {
        const r = this.queue[0];
        await submitCadIssue(r, { endpoint: this.url, timeoutMs: 8000 }).catch((e: Error) => {
          // trvale odmítnuté hlášení nesmí zdržovat ostatní
          if (!/HTTP 4(?:00|13|22)\b/.test(e.message)) throw e;
        });
        this.queue = this.queue.filter((x) => x !== r);
        writeAtomic(this.file, Buffer.from(JSON.stringify(this.queue)));
      }
    } catch {
      /* příjem neodpovídá: zůstane ve frontě a zkusí se za minutu */
    } finally {
      this.busy = false;
    }
  }
}
