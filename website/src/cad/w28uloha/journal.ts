/**
 * Deník kroků dlouhé úlohy (vlna 28, AG28-06). Postup úkolu (w28agenti/task-run.ts) je řada běhů nad jednou zakázkou. Každý
 * hotový běh se zapíše i s relací po něm; pokus po výpadku projde týž postup znovu, hotové běhy vezme z deníku a počítá až od
 * prvního, který chybí. Uvnitř přísného běhu (stavba modelu) naváže na kontrolní bod `mcad run --continue`
 * (w26pohyb/continue-store.ts), který běh ukládá každých 5 s.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NodeMcpEngine, type McpExecOpts, type McpStartExtra, type ToolResult } from "../cli/mcp";
import { SESSION_FILE } from "../cli/main";
import type { RunReport } from "../engine/protocol-types";
import { noteBug } from "../w28hlaseni/quiet";
import { clearPoint, CONTINUE_FILE } from "../w26pohyb/continue-store";

type Rec = { key: string; r: ToolResult; report: RunReport | null };

export class TaskJournal {
  readonly recs: Rec[] = [];
  private readonly file: string;
  dir: string | null;
  constructor(
    readonly at: string,
    dir: string | null,
    /** druhý a další pokus */
    readonly again: boolean,
    private readonly onDir: (dir: string) => void,
    private readonly onStep: (done: number) => void,
  ) {
    this.dir = dir;
    this.file = path.join(at, "denik.jsonl");
    if (!fs.existsSync(this.file)) return;
    for (const line of fs.readFileSync(this.file, "utf8").split("\n")) {
      if (!line) continue;
      try {
        this.recs.push(JSON.parse(line) as Rec);
      } catch (bug0) {
        noteBug(bug0, "w28uloha.journal");
        break; // zápis přerušený uprostřed řádku: krok se udělá znovu ze stavu před ním
      }
    }
    // zbytek přerušeného řádku nesmí pokazit další zápis
    fs.writeFileSync(this.file, this.recs.map((x) => JSON.stringify(x) + "\n").join(""));
  }
  /** složka balíku: pokus po výpadku pokračuje v té, kterou úloha založila */
  folder(make: () => string): string {
    if (!this.dir) {
      this.dir = make();
      this.onDir(this.dir);
    } else if (this.again && !this.recs.length) fs.rmSync(this.dir, { recursive: true, force: true }); // je v ní jen nedokončený začátek téže úlohy
    return this.dir;
  }
  private readonly state = (n: number) => path.join(this.at, `relace-${n}`);
  session(n: number): Uint8Array | null {
    return fs.existsSync(this.state(n)) ? new Uint8Array(fs.readFileSync(this.state(n))) : null;
  }
  keepSession(n: number, s: Uint8Array): void {
    fs.writeFileSync(`${this.state(n)}.tmp`, s);
    fs.renameSync(`${this.state(n)}.tmp`, this.state(n));
  }
  add(rec: Rec, session: Uint8Array | null): void {
    const n = this.recs.length + 1;
    // nejdřív stav, potom záznam: záznam bez stavu nesmí vzniknout
    if (session) this.keepSession(n, session);
    fs.appendFileSync(this.file, JSON.stringify(rec) + "\n");
    this.recs.push(rec);
    if (session) for (let k = 0; k < n; k++) fs.rmSync(this.state(k), { force: true });
    this.onStep(n);
  }
  /** jak daleko úloha je: hotové kroky, v rozdělaném kroku řádek kontrolního bodu */
  reached(): number {
    let next = 0;
    const f = this.dir && path.join(this.dir, CONTINUE_FILE);
    if (f && fs.existsSync(f)) next = Number(/"next":(\d+)/.exec(fs.readFileSync(f, "utf8"))?.[1] ?? 0);
    return this.recs.length * 100_000 + Math.min(next, 99_999);
  }
}

const keyOf = (v: unknown): string => createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 24);

/** engine zakázky úlohy: hotové běhy z deníku, zbytek počítá */
export class JournalEngine extends NodeMcpEngine {
  private n = 0;
  private inside = false;
  private ready = false;
  constructor(
    io: ConstructorParameters<typeof NodeMcpEngine>[0],
    a: ConstructorParameters<typeof NodeMcpEngine>[1],
    x: ConstructorParameters<typeof NodeMcpEngine>[2],
    private readonly j: TaskJournal,
  ) {
    super(io, a, x);
    // stav před úlohou (oprava hotového balíku, rozdělaná zakázka): nedokončený první krok se vrací k němu
    const f = path.join(this.outDir, SESSION_FILE);
    if (!j.again && !j.recs.length) {
      if (fs.existsSync(f)) j.keepSession(0, new Uint8Array(fs.readFileSync(f)));
      clearPoint(this.outDir); // bod dřívějšího běhu k této úloze nepatří
    }
  }

  private async step(key: string, o: McpExecOpts | null, run: () => Promise<ToolResult>): Promise<ToolResult> {
    const rec = this.j.recs[this.n];
    if (rec) {
      if (rec.key !== key) throw new Error("w28uloha: the steps differ from the journal");
      this.n++;
      if (rec.report) o?.onReport?.(rec.report);
      return rec.r;
    }
    if (!this.ready) {
      this.ready = true;
      const s = this.j.session(this.n);
      if (s) this.saved = s;
    }
    const r = await run();
    this.n++;
    this.j.add({ key, r: { ...r, images: undefined }, report: this.last }, this.saved);
    return r;
  }
  private last: RunReport | null = null;

  override async exec(script: string, o: McpExecOpts): Promise<ToolResult> {
    if (this.inside) return super.exec(script, o);
    const { onReport, ...plain } = o;
    return this.step(keyOf([script, plain]), o, () => {
      this.last = null;
      const fromPoint = this.j.again && o.strict; // přísný běh před bodem prošel bez ⚠, přeskočením se žádná hláška neztratí
      return super.exec(script, { ...o, fromPoint, onReport: (r) => ((this.last = r), onReport?.(r)) });
    });
  }
  override async start(kind: string | undefined, title: string | undefined, extra: McpStartExtra = {}): Promise<ToolResult> {
    return this.step(keyOf(["start", kind, title, extra]), null, async () => {
      this.inside = true;
      this.last = null;
      try {
        return await super.start(kind, title, extra);
      } finally {
        this.inside = false;
      }
    });
  }
}
