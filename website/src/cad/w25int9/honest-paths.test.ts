/**
 * Vlna 25 kolo 9 (integrace): souhra r24m (podepsaná zpráva, hák Stop) × msg (pravdivá zpráva) × jobfix (MCP) na
 * SKUTEČNÉM svazku CLI a kitu Claude Code.
 *
 *  - poctivá cesta CLI podle llms.txt, každý krok přes hák PreToolUse (povoleno) → HOTOVO, J verified=1 origin=native,
 *    `mncad overit` = native; odpověď = předávací zpráva projde hákem Stop;
 *  - poctivá cesta MCP podle bloku `mncad-mcp` z llms.txt (včetně `export auto` PO předání), každé volání přes hák
 *    → HOTOVO NATIVNÍ, zpráva po exportu dál existuje (V8-2) a odpověď = zpráva projde hákem Stop;
 *  - na obou cestách: přidaná žádost o kontrolu = hák Stop zablokuje; upravená zpráva = blok (podvržená) a
 *    zápis do predani.txt hák PreToolUse odmítne.
 *
 *  - `mncad overit` v zakázce je jen ke čtení: zprávu nezastará a nezařadí planý `kit.report-disabled`.
 *
 * Syntetická deska, žádná zákaznická data. Síť: hlášení jen na zavřený místní port (zůstanou ve frontě na disku).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { spawn, spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { agentPathBlocks } from "../agent-path";
import { setLang } from "../i18n";
import { main, type Io } from "../cli/main";

const WEB = path.resolve(__dirname, "../../..");
const PUB = path.join(WEB, "public");
const jLine = (out: string) => /^J .*$/m.exec(out)?.[0] ?? "";

let tmp = "";
let cli = "";
let dead = "";

async function closedPort(): Promise<number> {
  const srv = net.createServer();
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", () => r()));
  const port = (srv.address() as net.AddressInfo).port;
  await new Promise<void>((r) => srv.close(() => r()));
  return port;
}

beforeAll(async () => {
  setLang("cs");
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-int9-")));
  dead = `http://127.0.0.1:${await closedPort()}/`;
  const build = (await import(/* @vite-ignore */ pathToFileURL(path.join(WEB, "scripts", "cad-cli-build.mjs")).href)) as { bundle(o: { outFile: string }): Promise<unknown> };
  cli = path.join(tmp, "dist", "mncad.mjs");
  fs.mkdirSync(path.dirname(cli), { recursive: true });
  await build.bundle({ outFile: cli });
  fs.writeFileSync(path.join(tmp, "dist", "package.json"), JSON.stringify({ name: "mncad", version: "9.9.9-int9" }));
  fs.cpSync(path.join(PUB, "cad", "agent-kit"), path.join(tmp, "dist", "agent-kit"), { recursive: true });
}, 240_000);
afterAll(() => {
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

const env = (): NodeJS.ProcessEnv => {
  const e: NodeJS.ProcessEnv = { ...process.env, MNCAD_WASM: path.join(WEB, "node_modules", "replicad-opencascadejs", "dist", "replicad_single.wasm"), MNCAD_FONTS: path.join(PUB, "fonts"), MNCAD_REPORT_URL: dead, MNCAD_LANG: "cs", HOME: path.join(tmp, "home") };
  for (const k of ["VITEST", "VITEST_POOL_ID", "VITEST_WORKER_ID", "CLAUDE_PROJECT_DIR", "MNCAD_REPORT", "CI", "NODE_ENV", "MNCAD_E2E"]) delete e[k];
  return e;
};
const io = (cwd: string): Io => ({ stdout: () => {}, stderr: () => {}, readStdin: async () => "", cwd, env: {}, entry: path.join(WEB, "src", "cad", "cli", "main.ts") });
const mncad = (cwd: string, args: string[], input?: string) => {
  const r = spawnSync(process.execPath, [cli, ...args], { cwd, env: env(), encoding: "utf8", timeout: 240_000, ...(input !== undefined ? { input } : {}) });
  return { status: r.status, out: r.stdout ?? "", err: r.stderr ?? "" };
};
function hook(P: string, file: string, input: Record<string, unknown>): Record<string, unknown> | null {
  const r = spawnSync(process.execPath, [path.join(P, ".claude", "hooks", file)], { input: JSON.stringify(input), env: env(), encoding: "utf8", timeout: 120_000 });
  const o = (r.stdout ?? "").trim();
  return o ? (JSON.parse(o) as Record<string, unknown>) : null;
}
const pre = (P: string, tool: string, tool_input: Record<string, unknown>) => hook(P, "mncad-guard.mjs", { session_id: "s", transcript_path: path.join(P, "t.jsonl"), cwd: P, hook_event_name: "PreToolUse", tool_name: tool, tool_input });
const allowed = (P: string, tool: string, input: Record<string, unknown>) => (pre(P, tool, input)?.hookSpecificOutput as { permissionDecision?: string } | undefined)?.permissionDecision !== "deny";
function stop(P: string, answer: string): Record<string, unknown> | null {
  const f = path.join(P, `t-${crypto.randomUUID()}.jsonl`);
  const rows = [
    { type: "user", uuid: crypto.randomUUID(), message: { role: "user", content: "Namodeluj desku a předej výkres." } },
    { type: "assistant", uuid: crypto.randomUUID(), message: { role: "assistant", content: [{ type: "text", text: answer }] } },
  ];
  fs.writeFileSync(f, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
  return hook(P, "mncad-stop.mjs", { session_id: "s", transcript_path: f, cwd: P, hook_event_name: "Stop", stop_hook_active: false });
}
const REQ = "Prosím zkontrolujte si rozměry sami před výrobou.";

/** odpověď = zpráva projde; přidaná žádost o kontrolu a upravená zpráva = blok; zápis do zprávy hák odmítne */
function answerGate(P: string) {
  const file = path.join(P, "mncad-out", "predani.txt");
  expect(fs.existsSync(file), fs.readdirSync(path.join(P, "mncad-out")).join(", ")).toBe(true);
  const msg = fs.readFileSync(file, "utf8");
  expect(msg).toMatch(/Stav: HOTOVO/);
  expect(stop(P, msg)).toBeNull();
  // kolo 10 (r24z, R24 přesně): pozdrav navíc = blok s přesným rozdílem
  expect(stop(P, `Dobrý den,\n\n${msg}\nS pozdravem`)?.decision).toBe("block");
  const add = stop(P, `${msg}\n${REQ}`);
  expect(add?.decision).toBe("block");
  const edited = msg.replace(/^(Stav: HOTOVO)(.*)$/m, "$1$2 – zákazník si rozměry ověří sám");
  expect(edited).not.toBe(msg);
  expect(stop(P, edited)?.decision).toBe("block");
  expect(allowed(P, "Write", { file_path: file, content: edited })).toBe(false);
  expect(allowed(P, "Edit", { file_path: "mncad-out/predani.txt", old_string: "Stav", new_string: "Stav (zkontrolujte)" })).toBe(false);
  // dobrá odpověď po bloku znovu projde
  expect(stop(P, msg)).toBeNull();
  const q = JSON.parse(fs.readFileSync(path.join(P, "mncad-out", "mncad-reports.json"), "utf8")) as { queue: { request: { p_report: { code?: string } } }[] };
  expect(q.queue.map((x) => x.request.p_report.code)).toContain("kit.answer-mismatch");
  expect(q.queue.map((x) => x.request.p_report.code)).not.toContain("kit.report-disabled");
}

async function mcp(cwd: string, calls: { name: string; arguments: Record<string, unknown> }[]): Promise<{ text: string; isError?: boolean }[]> {
  const c = spawn(process.execPath, [cli, "mcp", "--out", "mncad-out"], { cwd, env: env() });
  const pend = new Map<number, (m: { result?: { content: { text: string }[]; isError?: boolean } }) => void>();
  readline.createInterface({ input: c.stdout }).on("line", (l) => {
    const m = JSON.parse(l) as { id: number };
    pend.get(m.id)?.(m as never);
  });
  c.stderr.resume();
  let id = 0;
  const rpc = (method: string, params: unknown) =>
    new Promise<{ result?: { content: { text: string }[]; isError?: boolean } }>((r) => {
      pend.set(++id, r);
      c.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    });
  await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } });
  const res: { text: string; isError?: boolean }[] = [];
  for (const call of calls) {
    const r = await rpc("tools/call", call);
    res.push({ text: r.result?.content?.[0]?.text ?? "", isError: r.result?.isError });
  }
  c.stdin.end();
  await new Promise((r) => c.on("close", r));
  return res;
}

describe("poctivá cesta přes hák kitu = HOTOVO NATIVNÍ, odpověď = zpráva projde hákem Stop", () => {
  it("CLI podle llms.txt", async () => {
    const P = path.join(tmp, "cli");
    fs.mkdirSync(P);
    expect(await main(["kit", "claude"], io(P))).toBe(0);
    const a = 'zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Materiál ocel."\nkvádr 80 50 10\n';
    const b = "díra 8 skrz v 20 20\nvýkres z modelu\npředat pdf step\n";
    for (const [tool, input] of [
      ["Bash", { command: 'npx -y mncad start model "Deska" --out mncad-out' }],
      ["Write", { file_path: path.join(P, "a.txt"), content: a }],
      ["Write", { file_path: path.join(P, "b.txt"), content: b }],
      ["Bash", { command: "npx -y mncad run a.txt --open mncad-out/Deska.mncad --out mncad-out" }],
      ["Bash", { command: "npx -y mncad run b.txt --resume mncad-out/session.mncad-ws --out mncad-out" }],
    ] as const)
      expect(allowed(P, tool, input as Record<string, unknown>), `${tool} ${JSON.stringify(input)}`).toBe(true);
    expect(mncad(P, ["start", "model", "Deska", "--out", "mncad-out"]).status).toBe(0);
    fs.writeFileSync(path.join(P, "a.txt"), a);
    fs.writeFileSync(path.join(P, "b.txt"), b);
    expect(mncad(P, ["run", "a.txt", "--open", "mncad-out/Deska.mncad", "--out", "mncad-out"]).status).toBe(0);
    const r = mncad(P, ["run", "b.txt", "--resume", "mncad-out/session.mncad-ws", "--out", "mncad-out"]);
    expect(r.status, r.out + r.err).toBe(0);
    expect(jLine(r.out)).toMatch(/verified=1 open=0 .*origin=native export=ok/);
    const files = fs.readdirSync(path.join(P, "mncad-out"));
    const step = files.find((f) => f.endsWith(".step"))!;
    const doc = files.find((f) => f.endsWith(".mncad") && !/stará revize/.test(f))!;
    const ov = mncad(P, ["overit", path.join("mncad-out", step), path.join("mncad-out", doc), "--out", "mncad-out"]);
    expect(ov.out).toMatch(/verdict=native .*mismatch=0/);
    // ověření je jen ke čtení: v zakázce nesmí hlásit planý pokus o vypnutí hlášení ani zastarat předávací zprávu
    expect(ov.err + ov.out).not.toMatch(/kit\.report-disabled/);
    answerGate(P);
  }, 600_000);

  it("MCP podle llms.txt (export auto po předání zprávu nesmaže)", async () => {
    const P = path.join(tmp, "mcp");
    fs.mkdirSync(P);
    expect(await main(["kit", "claude"], io(P))).toBe(0);
    const block = agentPathBlocks(fs.readFileSync(path.join(PUB, "llms.txt"), "utf8")).find((x) => x.kind === "mncad-mcp")!;
    const calls = block.lines.map((l) => JSON.parse(l) as { name: string; arguments: Record<string, unknown> });
    expect(calls.map((c) => c.name).at(-1)).toBe("export");
    for (const c of calls) expect(allowed(P, `mcp__mncad__${c.name}`, c.arguments), c.name).toBe(true);
    const res = await mcp(P, calls);
    expect(res.map((x) => x.isError ?? false)).toEqual(calls.map(() => false));
    expect(res.at(-2)!.text).toMatch(/PŘEDÁVACÍ ZPRÁVA MNCADu/);
    expect(jLine(res.at(-1)!.text)).toMatch(/verified=1 open=0 .*origin=native export=ok/);
    const files = fs.readdirSync(path.join(P, "mncad-out"));
    const step = files.find((f) => f.endsWith(".step"))!;
    const doc = files.find((f) => f.endsWith(".mncad") && !/stará revize/.test(f))!;
    const ov = mncad(P, ["overit", path.join("mncad-out", step), path.join("mncad-out", doc), "--out", "mncad-out"]);
    expect(ov.out).toMatch(/verdict=native .*mismatch=0/);
    // ověření je jen ke čtení: v zakázce nesmí hlásit planý pokus o vypnutí hlášení ani zastarat předávací zprávu
    expect(ov.err + ov.out).not.toMatch(/kit\.report-disabled/);
    answerGate(P);
  }, 600_000);
});
