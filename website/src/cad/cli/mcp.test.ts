/**
 * `mncad mcp` (vlna 25, kit – plán 4c.1, 4c.2): protokol MCP nad náhradní výpočetní stranou. Pravidla v `instructions`,
 * pět nástrojů, hlavička J / P a otisk MNCAD-RULES v KAŽDÉ odpovědi nástroje (i v chybě a před začátkem zakázky),
 * JSON-RPC chyby, oznámení bez odpovědi, smyčka stdio (jen JSON na stdout). Skutečné jádro přes stdio ověřuje
 * `scripts/cad-mcp-smoke.mjs` (balík z `npm pack`, viz poznámky stopy).
 */
import { PassThrough } from "node:stream";
import { describe, expect, it } from "vitest";
import { AGENT_RULES_SHORT, rulesStamp } from "../agent-strict-policy";
import type { AgentState } from "../engine/agent-state";
import { GRAMMAR } from "../engine/protocol";
import { setLang } from "../i18n";
import type { Io } from "./main";
import { MCP_TOOLS, mcpMain, McpServer, NO_JOB_HEADER, type McpEngine, type ToolResult } from "./mcp";

const agent = (cmd: "ok" | "stop"): AgentState => ({
  job: { id: "Z20261211-abcd", kind: "model", ended: false },
  verified: cmd === "ok",
  open: 0,
  missing: 0,
  verdicts: { command: cmd, solid: "valid", origin: "undetermined", export: "none", link: "none", lastValidRev: "r·1" },
  header: [`J job=Z20261211-abcd verified=${cmd === "ok" ? 1 : 0} open=0 missing=0 cmd=${cmd} solid=valid origin=undetermined export=none link=none rev=r·1`, "P po chybě: neobcházej – nahlas"],
  advice: cmd === "stop" ? [{ code: "parse.unused", fix: "oprav zápis", chapter: "Řádkové příkazy" }] : [],
});

class FakeEngine implements McpEngine {
  readonly version = "9.9.9-test";
  calls: string[] = [];
  async start(kind?: string, title?: string): Promise<ToolResult> {
    this.calls.push(`start ${kind ?? "-"} ${title ?? "-"}`);
    return { text: "✓ zakázka Z20261211-abcd začata", agent: agent("ok") };
  }
  async exec(script: string, o: { strict: boolean; formats: unknown; share: unknown }): Promise<ToolResult> {
    this.calls.push(`exec ${JSON.stringify(script)} strict=${o.strict} formats=${JSON.stringify(o.formats)} share=${String(o.share)}`);
    if (script.includes("chyba")) return { text: "MNCAD/1 STOP", isError: true, agent: agent("stop") };
    return { text: "MNCAD/1 OK" };
  }
  async report(text: string): Promise<ToolResult> {
    this.calls.push(`report ${text}`);
    return { text: "✓ zádrhel je ve frontě hlášení" };
  }
  async close() {}
}

const rpc = (id: number, method: string, params?: unknown) => ({ jsonrpc: "2.0", id, method, ...(params !== undefined ? { params } : {}) });
type CallRes = { content: { type: string; text: string }[]; isError?: boolean };
const textOf = (r: unknown) => ((r as { result: CallRes }).result.content[0].text ?? "").trimEnd().split("\n");

/** poslední řádky: J, P, (? …), MNCAD-RULES */
function expectHeader(lines: string[]) {
  expect(lines.at(-1)).toBe(`${rulesStamp()} · https://www.mnastrojarna.cz/cad/rezim-pro-agenty.md`);
  const j = lines.findIndex((l) => l.startsWith("J job="));
  expect(j).toBeGreaterThanOrEqual(0);
  expect(GRAMMAR.job.test(lines[j])).toBe(true);
  expect(GRAMMAR.rule.test(lines[j + 1])).toBe(true);
}

describe("McpServer – protokol", () => {
  setLang("cs");
  it("initialize: pravidla v instructions (krátká + úplná + otisk), verze protokolu, nástroje", async () => {
    const s = new McpServer(new FakeEngine(), "cs");
    const r = (await s.handle(rpc(1, "initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "t", version: "1" } }))) as { result: { instructions: string; protocolVersion: string; serverInfo: { name: string; version: string }; capabilities: { tools: unknown } } };
    expect(r.result.protocolVersion).toBe("2025-03-26");
    expect(r.result.serverInfo).toMatchObject({ name: "mncad", version: "9.9.9-test" });
    expect(r.result.capabilities.tools).toBeTruthy();
    expect(r.result.instructions).toContain(AGENT_RULES_SHORT.cs);
    expect(r.result.instructions).toContain(rulesStamp());
    expect(r.result.instructions).toMatch(/Python/);
    // neznámá verze klienta → nejnovější známá
    const r2 = (await s.handle(rpc(2, "initialize", { protocolVersion: "1999-01-01" }))) as { result: { protocolVersion: string } };
    expect(r2.result.protocolVersion).toBe("2025-06-18");
    const en = (await new McpServer(new FakeEngine(), "en").handle(rpc(3, "initialize", {}))) as { result: { instructions: string } };
    expect(en.result.instructions).toContain(AGENT_RULES_SHORT.en);
  });

  it("tools/list: start, run, stav, export, nahlasit se schématem vstupu", async () => {
    const r = (await new McpServer(new FakeEngine(), "cs").handle(rpc(1, "tools/list"))) as { result: { tools: { name: string; inputSchema: { type: string } }[] } };
    expect(r.result.tools.map((t) => t.name)).toEqual([...MCP_TOOLS]);
    for (const t of r.result.tools) expect(t.inputSchema.type).toBe("object");
  });

  it("každá odpověď nástroje končí hlavičkou J / P a otiskem pravidel – i před zakázkou a v chybě", async () => {
    const eng = new FakeEngine();
    const s = new McpServer(eng, "cs");
    // před start: hlavička bez zakázky
    const pre = textOf(await s.handle(rpc(1, "tools/call", { name: "run", arguments: { script: "kvádr 10 10 10" } })));
    expectHeader(pre);
    expect(pre).toEqual(expect.arrayContaining([...NO_JOB_HEADER()]));
    const st = textOf(await s.handle(rpc(2, "tools/call", { name: "start", arguments: { kind: "model", title: "Deska" } })));
    expectHeader(st);
    expect(st.find((l) => l.startsWith("J "))).toContain("job=Z20261211-abcd");
    // běh bez nového stavu: zopakuje poslední hlavičku zakázky
    const ok = textOf(await s.handle(rpc(3, "tools/call", { name: "run", arguments: { script: "kvádr 10 10 10" } })));
    expectHeader(ok);
    expect(ok.find((l) => l.startsWith("J "))).toContain("job=Z20261211-abcd");
    const bad = (await s.handle(rpc(4, "tools/call", { name: "run", arguments: { script: "chyba" } }))) as { result: CallRes };
    expect(bad.result.isError).toBe(true);
    const bl = textOf(bad);
    expectHeader(bl);
    expect(bl.some((l) => l.startsWith("? parse.unused"))).toBe(true);
    for (const [i, name, args] of [
      [5, "stav", {}],
      [6, "export", { formats: "step,pdf" }],
      [7, "nahlasit", { text: "zádrhel" }],
      [8, "run", {}],
      [9, "export", { formats: "none" }],
      [10, "nahlasit", { text: "  " }],
    ] as const) {
      const r = await s.handle(rpc(i, "tools/call", { name, arguments: args }));
      expectHeader(textOf(r));
    }
    expect(eng.calls).toEqual([
      'exec "kvádr 10 10 10" strict=true formats="none" share=false',
      "start model Deska",
      'exec "kvádr 10 10 10" strict=true formats="none" share=false',
      'exec "chyba" strict=true formats="none" share=false',
      'exec "zakázka stav" strict=false formats="none" share=false',
      'exec "" strict=false formats=["step","pdf"] share=false',
      "report zádrhel",
    ]);
  });

  it("chybné parametry: isError s hlavičkou, výpočet se nevolá; strict:false projde", async () => {
    const eng = new FakeEngine();
    const s = new McpServer(eng, "cs");
    const r = (await s.handle(rpc(1, "tools/call", { name: "run", arguments: { script: 5 } }))) as { result: CallRes };
    expect(r.result.isError).toBe(true);
    expect(r.result.content[0].text).toMatch(/script/);
    await s.handle(rpc(2, "tools/call", { name: "run", arguments: { script: "x", strict: false } }));
    expect(eng.calls).toEqual(['exec "x" strict=false formats="none" share=false']);
  });

  it("JSON-RPC: neznámá metoda -32601, neznámý nástroj -32602, oznámení bez odpovědi, ping", async () => {
    const s = new McpServer(new FakeEngine(), "cs");
    expect(await s.handle(rpc(1, "resources/list"))).toMatchObject({ error: { code: -32601 } });
    expect(await s.handle(rpc(2, "tools/call", { name: "python", arguments: {} }))).toMatchObject({ error: { code: -32602 } });
    expect(await s.handle({ jsonrpc: "2.0", method: "notifications/initialized" })).toBeNull();
    expect(await s.handle(rpc(3, "ping"))).toEqual({ jsonrpc: "2.0", id: 3, result: {} });
    expect(await s.handle({ foo: 1 })).toMatchObject({ error: { code: -32600 } });
  });
});

describe("mcpMain – stdio", () => {
  it("řádky JSON dovnitř, jen JSON ven (console.log jde na stderr), konec vstupu = kód 0", async () => {
    const out: string[] = [];
    const err: string[] = [];
    const io: Io = { stdout: (s) => out.push(s), stderr: (s) => err.push(s), readStdin: async () => "", cwd: "/", env: {}, entry: "/x/mncad.mjs" };
    const input = new PassThrough();
    const eng = new FakeEngine();
    const done = mcpMain({ cmd: "mcp", out: "mncad-out", lang: "cs", timeout: 300, maxMem: 2048 }, io, input, eng);
    input.write(JSON.stringify(rpc(1, "initialize", {})) + "\n");
    input.write("{nesmysl\n");
    input.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
    input.write(JSON.stringify(rpc(2, "tools/call", { name: "nahlasit", arguments: { text: "x" } })) + "\n");
    console.log("ladicí výpis nesmí na stdout");
    input.end();
    expect(await done).toBe(0);
    const msgs = out.map((l) => JSON.parse(l) as { id: number | null; error?: { code: number }; result?: unknown });
    expect(msgs.map((m) => m.id)).toEqual([1, null, 2]);
    expect(msgs[1].error?.code).toBe(-32700);
    expect(err.join("\n")).toContain("ladicí výpis nesmí na stdout");
    expect(err[0]).toContain(rulesStamp());
  });
});
