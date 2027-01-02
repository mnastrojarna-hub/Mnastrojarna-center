/** ZV28-04: dlouhý běh v MCP – průběh během volání, číslo běhu po vypršení čekání, výsledek přes `stav` */
import { beforeEach, describe, expect, it } from "vitest";
import { McpServer, type McpEngine, type ToolResult } from "../cli/mcp";
import { setLang } from "../i18n";
import { WorkMeter } from "./prubeh";

beforeEach(() => setLang("cs"));
type Res = { result: { content: { text: string }[]; isError?: boolean; structuredContent?: Record<string, unknown> } };
const call = (id: number, name: string, args: unknown, token?: string) => ({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args, ...(token ? { _meta: { progressToken: token } } : {}) } });

class Slow implements McpEngine {
  readonly version = "t";
  runs: string[] = [];
  free: ((r: ToolResult) => void) | null = null;
  stopped = 0;
  meter = new WorkMeter();
  work = () => this.meter.state(Date.now());
  stopRun = () => (this.stopped++, this.free?.({ text: "✗ zrušeno", isError: true }));
  start = async () => ({ text: "start" });
  report = async () => ({ text: "hlášení" });
  close = async () => undefined;
  exec(script: string): Promise<ToolResult> {
    this.runs.push(script);
    if (!script.startsWith("dlouhý")) return Promise.resolve({ text: "MCAD/1 OK" });
    const t = Date.now();
    this.meter.start("clash", t - 60_000, "kolize");
    for (let i = 0; i <= 10; i++) this.meter.step({ op: "interference", index: i, total: 20 }, t - 10_000 + i * 1000, "Kontroluji kolize");
    return new Promise((r) => (this.free = (x) => (this.meter.end(), (this.free = null), r(x))));
  }
}
const go = (wait: number, notes?: Record<string, unknown>[]) => {
  const e = new Slow();
  return { e, s: new McpServer(e, "cs", wait, notes ? (m) => void notes.push(m) : undefined) };
};
const ask = async (s: McpServer, name: string, args: unknown, token?: string) => ((await s.handle(call(1, name, args, token))) as Res).result;

describe("dlouhý běh", () => {
  it("po vypršení čekání vrátí číslo běhu s procenty a zbývajícím časem; výsledek dodá stav", async () => {
    const { e, s } = go(0.05);
    const r = await ask(s, "run", { script: "dlouhý" });
    expect(r.content[0].text).toContain("Běh B-1 (run) ještě počítá");
    expect(r.content[0].text).toContain("Kontroluji kolize: 50 %");
    expect(r.content[0].text).toMatch(/= progress state=running op=clash pct=50 elapsed=60 left=\d+ /);
    expect(r.structuredContent).toMatchObject({ status: "running", finished: false, task: { id: "B-1" }, progress: { percent: 50, wait: "yes" }, next: { tool: "stav", arguments: { task: "B-1" } } });
    // totéž volání znovu nic druhého nespustí, jiné se neprovede
    await ask(s, "run", { script: "dlouhý" });
    const other = await ask(s, "run", { script: "kvádr 1 1 1" });
    expect(other.isError).toBe(true);
    expect(other.content[0].text).toContain("se neprovedl");
    expect((await ask(s, "start", {})).content[0].text).toContain("se neprovedl");
    expect(e.runs).toEqual(["dlouhý"]);
    setTimeout(() => e.free!({ text: "MCAD/1 OK hotovo" }), 20);
    expect((await ask(s, "stav", { task: "B-1", wait: 5 })).content[0].text).toContain("MCAD/1 OK hotovo");
    // znovu na týž běh: výsledek je pořád k mání; bez čísla už stav zakázky
    expect((await ask(s, "stav", { task: "b-1" })).content[0].text).toContain("hotovo");
    await ask(s, "stav", {});
    expect(e.runs.at(-1)).toBe("zakázka stav");
  });
  it("nevyzvednutý výsledek další volání připomene", async () => {
    const { e, s } = go(0.02);
    await ask(s, "export", {}).catch(() => undefined);
    await ask(s, "run", { script: "dlouhý" });
    e.free!({ text: "MCAD/1 OK" });
    await new Promise((r) => setTimeout(r, 5));
    expect((await ask(s, "run", { script: "kvádr 1 1 1" })).content[0].text).toContain("Běh B-2 mezitím doběhl");
  });
  it("stop=true běh zruší", async () => {
    const { e, s } = go(0.02);
    await ask(s, "run", { script: "dlouhý" });
    expect((await ask(s, "stav", { stop: true })).content[0].text).toContain("✗ zrušeno");
    expect(e.stopped).toBe(1);
  });
});

describe("notifications/progress", () => {
  it("chodí jen s progressToken, hodnota roste a věta nese procenta", async () => {
    const notes: Record<string, unknown>[] = [];
    const { e, s } = go(10, notes);
    const p = ask(s, "run", { script: "dlouhý" }, "tok");
    await new Promise((r) => setTimeout(r, 4600));
    e.free!({ text: "MCAD/1 OK" });
    await p;
    const at = notes.length;
    expect(at).toBeGreaterThanOrEqual(1);
    const par = notes.map((n) => n.params as { progressToken: string; progress: number; total?: number; message: string });
    expect(notes[0].method).toBe("notifications/progress");
    expect(par[0]).toMatchObject({ progressToken: "tok", message: expect.stringContaining("50 %") });
    expect(par[0].total!).toBeGreaterThan(par[0].progress);
    expect(par.every((x, i) => !i || x.progress > par[i - 1].progress)).toBe(true);
    await new Promise((r) => setTimeout(r, 2200));
    expect(notes.length).toBe(at);
    await ask(s, "run", { script: "kvádr 1 1 1" });
    expect(notes.length).toBe(at);
  }, 15_000);
});
