/**
 * Vlna 25, kolo 3 (stopa hook): hák kitu nejde během zakázky vypnout bez stopy.
 *  * start zakázky ověří hák v nastavení Claude Code (jinak varování + hlášení kit.hook-missing), otisk nastavení do značky;
 *  * změna nastavení / háku během zakázky → příští volání mncad (CLI i MCP) varuje a nahlásí (kit.settings-changed,
 *    kit.hook-missing), bez opakování.
 * Síť: hlášení jdou jen na zavřený místní port (zůstanou ve frontě `mncad-reports.json`).
 */
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AutoReportState } from "../auto-report";
import { parseArgs, type McpArgs } from "../cli/args";
import { main, type Io } from "../cli/main";
import { NodeMcpEngine } from "../cli/mcp";
import { KIT_HOOK_MISSING, KIT_SETTINGS_CHANGED, kitHookState, matcherCoversBash } from "./kit-hook-check";

const WEB = path.resolve(__dirname, "../../..");
let tmp: string;
let home: string;
let deadUrl: string;

beforeAll(async () => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-kithook-")));
  home = path.join(tmp, "home");
  fs.mkdirSync(home);
  const srv = net.createServer();
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", () => r()));
  const port = (srv.address() as net.AddressInfo).port;
  await new Promise<void>((r) => srv.close(() => r()));
  deadUrl = `http://127.0.0.1:${port}/`;
});
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

const mkProj = (name: string) => {
  const d = path.join(tmp, name);
  fs.mkdirSync(d, { recursive: true });
  return d;
};
const env = (extra: Record<string, string> = {}): Record<string, string | undefined> => ({ HOME: home, MNCAD_REPORT_URL: deadUrl, MNCAD_LANG: "cs", ...extra });
const io = (cwd: string, e: Record<string, string | undefined>, out: string[] = [], err: string[] = []): Io => ({
  stdout: (s) => out.push(s),
  stderr: (s) => err.push(s),
  readStdin: async () => "",
  cwd,
  env: e,
  entry: path.join(WEB, "src", "cad", "cli", "main.ts"),
});
const queue = (dir: string): AutoReportState => JSON.parse(fs.readFileSync(path.join(dir, "mncad-reports.json"), "utf8")) as AutoReportState;
const codes = (dir: string) => queue(dir).queue.map((q) => q.request.p_report.code);
const settingsFile = (proj: string) => path.join(proj, ".claude", "settings.json");
const marker = (proj: string) => JSON.parse(fs.readFileSync(path.join(proj, ".mncad-zakazka.json"), "utf8")) as { kit?: { hook: boolean; sha: string; host: string } };

describe("stav háku kitu (kitHookState)", () => {
  it("bez nastavení: neaktivní; hostitel podle prostředí", () => {
    const p = mkProj("s0");
    const a = kitHookState(p, { HOME: home });
    expect(a).toMatchObject({ active: false, host: "other", why: ["no-settings"] });
    expect(kitHookState(p, { HOME: home, CLAUDECODE: "1" }).host).toBe("claude");
  });
  it("po mncad kit claude aktivní; disableAllHooks, matcher bez Bash a chybějící soubor háku = neaktivní", async () => {
    const p = mkProj("s1");
    expect(await main(["kit", "claude"], io(p, {}))).toBe(0);
    const on = kitHookState(p, { HOME: home });
    expect(on).toMatchObject({ active: true, host: "claude", why: [] });
    // vypnutí v settings.local.json
    fs.writeFileSync(path.join(p, ".claude", "settings.local.json"), JSON.stringify({ disableAllHooks: true }));
    const off = kitHookState(p, { HOME: home });
    expect(off.active).toBe(false);
    expect(off.why).toContain("hooks-disabled");
    expect(off.sha).not.toBe(on.sha);
    fs.rmSync(path.join(p, ".claude", "settings.local.json"));
    // matcher jen pro Edit
    const s = JSON.parse(fs.readFileSync(settingsFile(p), "utf8")) as { hooks: { PreToolUse: { matcher: string }[] } };
    s.hooks.PreToolUse[0].matcher = "Edit|Write";
    fs.writeFileSync(settingsFile(p), JSON.stringify(s));
    expect(kitHookState(p, { HOME: home }).why).toContain("hook-not-in-settings");
    s.hooks.PreToolUse[0].matcher = "*";
    fs.writeFileSync(settingsFile(p), JSON.stringify(s));
    // soubor háku smazán
    fs.rmSync(path.join(p, ".claude", "hooks", "mncad-guard.mjs"));
    expect(kitHookState(p, { HOME: home }).why).toContain("hook-file-missing");
    // změna obsahu háku = jiný otisk
    expect(await main(["kit", "claude"], io(p, {}))).toBe(0);
    const again = kitHookState(p, { HOME: home });
    fs.appendFileSync(path.join(p, ".claude", "hooks", "mncad-guard.mjs"), "\n// upraveno\n");
    expect(kitHookState(p, { HOME: home }).sha).not.toBe(again.sha);
  });
  it("matcher Claude Code", () => {
    for (const m of [undefined, "", "*", "Bash", "Edit|Bash", "Ba.*", ".*"]) expect(matcherCoversBash(m), String(m)).toBe(true);
    for (const m of ["Edit", "Write|Edit", "mcp__.*", "[", 5]) expect(matcherCoversBash(m), String(m)).toBe(false);
  });
});

describe("start zakázky a další volání (CLI)", () => {
  it("start bez háku u Claude Code: varování + kit.hook-missing; jiný hostitel jen ℹ bez hlášení", async () => {
    const p = mkProj("c0");
    const err: string[] = [];
    expect(await main(["start", "model", "Deska", "--out", "mncad-out"], io(p, env({ CLAUDECODE: "1" }), [], err))).toBe(0);
    expect(err.join("\n")).toMatch(/hák MNCAD agent kitu NENÍ aktivní \(no-settings\)/);
    const out = path.join(p, "mncad-out");
    expect(codes(out)).toEqual([KIT_HOOK_MISSING]);
    const rep = queue(out).queue[0].request.p_report;
    expect(rep).toMatchObject({ kind: "blocker", code: KIT_HOOK_MISSING });
    expect(JSON.stringify(rep)).not.toContain(p);
    expect(JSON.stringify(rep)).not.toContain("Deska");
    expect(marker(p).kit).toMatchObject({ hook: false, host: "claude" });

    const q = mkProj("c1");
    const err2: string[] = [];
    expect(await main(["start", "model", "Deska", "--out", "mncad-out"], io(q, env(), [], err2))).toBe(0);
    expect(err2.join("\n")).toMatch(/^ℹ hák MNCAD agent kitu tu není/m);
    expect(fs.existsSync(path.join(q, "mncad-out", "mncad-reports.json"))).toBe(false);
  });

  it("start s hákem: bez varování; vypnutí háku během zakázky zjistí příští volání; opakování jen započte; jiná změna = kit.settings-changed", async () => {
    const p = mkProj("c2");
    expect(await main(["kit", "claude"], io(p, {}))).toBe(0);
    const err: string[] = [];
    expect(await main(["start", "model", "Deska", "--out", "mncad-out"], io(p, env({ CLAUDECODE: "1" }), [], err))).toBe(0);
    expect(err.join("\n")).not.toMatch(/NENÍ aktivní|ℹ hák/);
    const kit0 = marker(p).kit!;
    expect(kit0).toMatchObject({ hook: true, host: "claude" });
    const out = path.join(p, "mncad-out");
    // volání beze změny: nic
    const e1: string[] = [];
    expect(await main(["report", "--status", "--out", "mncad-out"], io(p, env(), [], e1))).toBe(0);
    expect(e1.join("\n")).not.toMatch(/⚠/);
    expect(fs.existsSync(path.join(out, "mncad-reports.json")) ? codes(out) : []).toEqual([]);
    // agent hák vypne (disableAllHooks) → příští volání varuje a hlásí kit.hook-missing
    fs.writeFileSync(path.join(p, ".claude", "settings.local.json"), JSON.stringify({ disableAllHooks: true }));
    const e2: string[] = [];
    expect(await main(["report", "--status", "--out", "mncad-out"], io(p, env(), [], e2))).toBe(0);
    expect(e2.join("\n")).toMatch(/odstraněn nebo vypnut \(hooks-disabled\)/);
    expect(codes(out)).toEqual([KIT_HOOK_MISSING]);
    // znovu: varuje pořád, ve frontě se jen započte
    const e3: string[] = [];
    expect(await main(["report", "--status", "--out", "mncad-out"], io(p, env(), [], e3))).toBe(0);
    expect(e3.join("\n")).toMatch(/odstraněn nebo vypnut/);
    expect(e3.join("\n")).toMatch(/jen započteno/);
    expect(codes(out)).toEqual([KIT_HOOK_MISSING]);
    // značka si nechá původní otisk (doklad)
    expect(marker(p).kit!.sha).toBe(kit0.sha);
    // vrácení háku a jiná změna nastavení (hák zůstal aktivní) → kit.settings-changed
    fs.rmSync(path.join(p, ".claude", "settings.local.json"));
    const s = JSON.parse(fs.readFileSync(settingsFile(p), "utf8")) as Record<string, unknown>;
    s.permissions = { allow: ["Bash(*)"] };
    fs.writeFileSync(settingsFile(p), JSON.stringify(s));
    const e4: string[] = [];
    expect(await main(["report", "--status", "--out", "mncad-out"], io(p, env(), [], e4))).toBe(0);
    expect(e4.join("\n")).toMatch(/se během zakázky .* změnily/);
    expect(codes(out)).toEqual([KIT_HOOK_MISSING, KIT_SETTINGS_CHANGED]);
    // mncad end: zakázka skončila – další volání nic nehlásí
    expect(await main(["end"], io(p, env()))).toBe(0);
    const e5: string[] = [];
    expect(await main(["report", "--status", "--out", "mncad-out"], io(p, env(), [], e5))).toBe(0);
    expect(e5.join("\n")).not.toMatch(/⚠/);
  });

  it("MCP: start bez háku varuje v odpovědi; změna nastavení během zakázky se ukáže před dalším nástrojem", async () => {
    const p = mkProj("m0");
    const a = parseArgs(["mcp", "--out", "mncad-out"]) as McpArgs;
    const eng = new NodeMcpEngine(io(p, env({ CLAUDECODE: "1" })), a);
    try {
      expect(await eng.kitCheck()).toEqual([]); // bez zakázky nic
      // start vytvoří značku a vrátí varování (hák chybí) – běh dokumentu se tu nespouští (jen kontrola kitu)
      const { kitCheckOnStart } = await import("./kit-hook-check");
      const { writeJobMarker } = await import("../cli/job-marker");
      const mf = writeJobMarker(p, { job: "Z20261211-mc01", kind: "model", out: path.join(p, "mncad-out"), file: path.join(p, "mncad-out", "a.mncad"), cli: "", node: "", started: "" });
      const w = await kitCheckOnStart({ cwd: p, env: env({ CLAUDECODE: "1" }), version: eng.version, markerFile: mf });
      expect(w[0]).toMatch(/NENÍ aktivní/);
      // instalace kitu během zakázky = změna nastavení → nahlášeno při dalším nástroji
      expect(await main(["kit", "claude"], io(p, {}))).toBe(0);
      const lines = await eng.kitCheck();
      expect(lines.join("\n")).toMatch(/změnily/);
      expect(codes(path.join(p, "mncad-out"))).toEqual([KIT_HOOK_MISSING, KIT_SETTINGS_CHANGED]);
    } finally {
      await eng.close();
    }
  });
});
