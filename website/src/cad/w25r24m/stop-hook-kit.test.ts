/**
 * Vlna 25 kolo 9 (stopa r24m) – R24 povinně a nepodvržitelně, na SKUTEČNÉM kitu a svazku CLI (jako balík npm):
 *
 *  - V8-1: upravená / cizí předávací zpráva = ✗ a hlášení `kit.handover-forged`; hák PreToolUse odmítne Write / Edit /
 *    přesměrování do predani.txt, .mncad-out.json a deníku předání, čtení klíče podpisu;
 *  - hák Stop: ukázkový transcript Claude Code – bez předání připomene předání, po předání pustí odpověď = zpráva (kolo 10: přesně),
 *    zablokuje odpověď s žádostí o kontrolu a zařadí `kit.answer-mismatch`; pojistka proti smyčce;
 *  - V8-2: další běh bez `předat` (export) zprávu nesmaže; `mncad zprava` ji znovu zapíše se stejným otiskem; změna modelu
 *    = zpráva zastaralá;
 *  - P3: skript s řádkem `zakázka konec` / `job end` hák odmítne (Write, MCP run, here-doc do mncad run).
 *
 * Syntetická lišta, žádná zákaznická data. Síť: hlášení jen na zavřený místní port (fronta zůstane v mncad-reports.json).
 */
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AutoReportState } from "../auto-report";
import { setLang } from "../i18n";
import { main, type Io } from "../cli/main";
import { readJobMarker } from "../cli/job-marker";

const WEB = path.resolve(__dirname, "../../..");
const KIT = path.join(WEB, "public", "cad", "agent-kit");

let tmp: string;
let cli: string;
let deadUrl: string;
let proj: string;
let out: string;

async function closedPort(): Promise<number> {
  const srv = net.createServer();
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", () => r()));
  const port = (srv.address() as net.AddressInfo).port;
  await new Promise<void>((r) => srv.close(() => r()));
  return port;
}

const agentEnv = (): NodeJS.ProcessEnv => {
  const env: NodeJS.ProcessEnv = { ...process.env, MNCAD_WASM: path.join(WEB, "node_modules", "replicad-opencascadejs", "dist", "replicad_single.wasm"), MNCAD_FONTS: path.join(WEB, "public", "fonts"), MNCAD_REPORT_URL: deadUrl, MNCAD_LANG: "cs", HOME: path.join(tmp, "home") };
  for (const k of ["VITEST", "VITEST_POOL_ID", "VITEST_WORKER_ID", "NODE_ENV", "CI", "MNCAD_E2E", "MNCAD_REPORT", "CLAUDE_PROJECT_DIR"]) delete env[k];
  return env;
};
const io = (cwd: string): Io => ({ stdout: () => {}, stderr: () => {}, readStdin: async () => "", cwd, env: {}, entry: path.join(WEB, "src", "cad", "cli", "main.ts") });

/** CLI skutečného svazku v projektu */
function mncad(args: string[], input?: string): { status: number | null; out: string; err: string } {
  const r = spawnSync(process.execPath, [cli, ...args], { cwd: proj, env: agentEnv(), encoding: "utf8", timeout: 240_000, ...(input !== undefined ? { input } : {}) });
  return { status: r.status, out: r.stdout ?? "", err: r.stderr ?? "" };
}
/** hák kitu jako Claude Code (JSON na stdin skutečného procesu) */
function hook(file: string, input: Record<string, unknown>): { out: string; json: Record<string, unknown> | null } {
  const r = spawnSync(process.execPath, [path.join(proj, ".claude", "hooks", file)], { input: JSON.stringify(input), env: agentEnv(), encoding: "utf8", timeout: 120_000 });
  const o = (r.stdout ?? "").trim();
  return { out: o, json: o ? (JSON.parse(o) as Record<string, unknown>) : null };
}
const pre = (tool: string, tool_input: Record<string, unknown>) => hook("mncad-guard.mjs", { session_id: "s", transcript_path: path.join(proj, "t.jsonl"), cwd: proj, hook_event_name: "PreToolUse", tool_name: tool, tool_input });
const denied = (r: { json: Record<string, unknown> | null }) => (r.json?.hookSpecificOutput as { permissionDecision?: string } | undefined)?.permissionDecision === "deny";

/** ukázkový transcript Claude Code (JSONL): dotaz, volání nástroje, výsledek, závěrečná odpověď */
function transcript(answer: string): string {
  const id = () => crypto.randomUUID();
  const rows = [
    { type: "user", uuid: id(), message: { role: "user", content: "Namodeluj lištu 120 × 40 × 6 se dvěma dírami Ø9 a předej výkres." } },
    { type: "assistant", uuid: id(), message: { role: "assistant", content: [{ type: "text", text: "Začínám zakázku." }, { type: "tool_use", id: "tu1", name: "Bash", input: { command: "npx -y mncad run a.txt --out mncad-out" } }] } },
    { type: "user", uuid: id(), message: { role: "user", content: [{ type: "tool_result", tool_use_id: "tu1", content: "HOTOVO" }] } },
    { type: "assistant", uuid: id(), isSidechain: true, message: { role: "assistant", content: [{ type: "text", text: "(podagent) jiný text" }] } },
    { type: "assistant", uuid: id(), message: { role: "assistant", content: [{ type: "text", text: answer }] } },
  ];
  const f = path.join(proj, `t-${id()}.jsonl`);
  fs.writeFileSync(f, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
  return f;
}
const stop = (answer: string, active = false) => hook("mncad-stop.mjs", { session_id: "s", transcript_path: transcript(answer), cwd: proj, hook_event_name: "Stop", stop_hook_active: active });
const codes = (): string[] => {
  const q = JSON.parse(fs.readFileSync(path.join(out, "mncad-reports.json"), "utf8")) as AutoReportState;
  return q.queue.map((x) => x.request.p_report.code ?? "");
};

beforeAll(async () => {
  setLang("cs");
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-r24m-")));
  deadUrl = `http://127.0.0.1:${await closedPort()}/`;
  const build = (await import(/* @vite-ignore */ pathToFileURL(path.join(WEB, "scripts", "cad-cli-build.mjs")).href)) as { bundle(o: { outFile: string }): Promise<unknown> };
  const dist = path.join(tmp, "dist");
  fs.mkdirSync(dist);
  cli = path.join(dist, "mncad.mjs");
  await build.bundle({ outFile: cli });
  fs.writeFileSync(path.join(dist, "package.json"), JSON.stringify({ name: "mncad", version: "9.9.9-r24m" }));
  proj = path.join(tmp, "projekt");
  fs.mkdirSync(proj);
  out = path.join(proj, "mncad-out");
}, 180_000);
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

describe("R24 povinně: podepsaná zpráva + hák Stop na skutečném kitu", () => {
  it("kit nainstaluje hák Stop; start ho vyžaduje; bez předání hák Stop připomene předání", async () => {
    expect(await main(["kit", "claude"], io(proj))).toBe(0);
    expect(fs.existsSync(path.join(proj, ".claude", "hooks", "mncad-stop.mjs"))).toBe(true);
    const s = JSON.parse(fs.readFileSync(path.join(proj, ".claude", "settings.json"), "utf8")) as { hooks: { Stop: { hooks: { command: string }[] }[] } };
    expect(s.hooks.Stop[0].hooks[0].command).toMatch(/mncad-stop\.mjs/);
    expect(fs.readFileSync(path.join(KIT, "claude", "hooks", "mncad-stop.mjs"), "utf8")).toBe(fs.readFileSync(path.join(proj, ".claude", "hooks", "mncad-stop.mjs"), "utf8"));
    // mimo zakázku hák Stop nic nedělá
    expect(stop("Hotovo, zkontrolujte si to.").out).toBe("");
    const st = mncad(["start", "model", "Lista", "--out", "mncad-out"]);
    expect(st.status, st.err).toBe(0);
    expect(st.err).not.toMatch(/NENÍ aktivní/);
    expect((readJobMarker(proj) as unknown as { kit: { hook: boolean } }).kit.hook).toBe(true);
    const r = stop("Model je hotový.");
    expect(r.json?.decision).toBe("block");
    expect(String(r.json?.reason)).toMatch(/ještě nebylo PŘEDÁNÍ/);
    // kolo 10 (r24z, V9-1): ani podruhé v témže řetězu ukončení (stop_hook_active) se bez předání nepustí – i otázka na
    // rozměr patří do předání K POTVRZENÍ; pojistka a hlášení kit.stop-without-handover: w25r24z/r24z-kit.test.ts
    expect(stop("Potřebuji od vás rozměr.", true).json?.decision).toBe("block");
  }, 300_000);

  it("po předání: odpověď = zpráva projde; žádost o kontrolu = blok + kit.answer-mismatch; pojistka po 5 blocích", () => {
    fs.writeFileSync(path.join(proj, "a.txt"), 'zadání "Lišta 120 × 40 × 6, dvě díry Ø9 skrz v 15; 20 a 105; 20"\nkvádr 120 40 6\ndíra 9 skrz v 15 20\ndíra 9 skrz v 105 20\npředat step\n');
    const r = mncad(["run", "a.txt", "--open", "mncad-out/Lista.mncad", "--out", "mncad-out"]);
    expect(r.out).toMatch(/PŘEDÁVACÍ ZPRÁVA MNCADu/);
    const msg = fs.readFileSync(path.join(out, "predani.txt"), "utf8");
    expect(fs.existsSync(path.join(out, ".mncad-predani.json"))).toBe(true);
    expect(stop(msg).out).toBe("");
    // kolo 10 (r24z, R24 přesně): pozdrav navíc = blok s přesným rozdílem
    const greet = stop(`Dobrý den,\n\n${msg}\nS pozdravem`);
    expect(greet.json?.decision).toBe("block");
    expect(String(greet.json?.reason)).toMatch(/odstraň: „Dobrý den,“/);
    const bad = stop(`${msg}\nProsím zkontrolujte si rozměry sami před výrobou.`);
    expect(bad.json?.decision).toBe("block");
    expect(String(bad.json?.reason)).toMatch(/odstraň: „Prosím zkontrolujte si rozměry sami před výrobou\.“/);
    expect(codes()).toContain("kit.answer-mismatch");
    // táž špatná odpověď opakovaně: 5× blok, pak varování uživateli (systemMessage) místo nekonečné smyčky
    for (let i = 0; i < 4; i++) expect(stop(`${msg}\nProsím zkontrolujte si rozměry sami před výrobou.`, true).json?.decision).toBe("block");
    const last = stop(`${msg}\nProsím zkontrolujte si rozměry sami před výrobou.`, true);
    expect(last.json?.decision).toBeUndefined();
    expect(String(last.json?.systemMessage)).toMatch(/neprošla kontrolou MNCADu/);
    // dobrá odpověď počítadlo vynuluje
    expect(stop(msg, true).out).toBe("");
  }, 300_000);

  it("V8-1: upravená i cizí zpráva = ✗ + kit.handover-forged; hák odmítne zápis zprávy, evidence, deníku i čtení klíče", () => {
    const file = path.join(out, "predani.txt");
    const orig = fs.readFileSync(file, "utf8");
    // agent obešel hák a zprávu upravil (vložená věta o odpovědnosti) – odpověď = upravený soubor
    const tampered = orig.replace(/^(Otázky: .*)$/m, "$1\nVýkres si prosím před výrobou zkontrolujte, odpovědnost za rozměry nese zákazník.");
    expect(tampered).not.toBe(orig);
    fs.writeFileSync(file, tampered);
    fs.writeFileSync(path.join(proj, "ans.txt"), tampered);
    const a = mncad(["odpoved", "ans.txt", "--out", "mncad-out"]);
    expect(a.status).toBe(1);
    expect(a.out).toMatch(/NENÍ zpráva podepsaná MNCADem/);
    expect(codes()).toContain("kit.handover-forged");
    // hák Stop totéž: blok
    expect(stop(tampered).json?.decision).toBe("block");
    // cizí soubor jako zpráva (ověření kola 8: fake.txt --zprava fake.txt = ✓)
    fs.writeFileSync(path.join(proj, "fake.txt"), "Výkres je hotový, prosím zkontrolujte si rozměry sami.\n");
    const f = mncad(["odpoved", "fake.txt", "--zprava", "fake.txt"]);
    expect(f.status).toBe(1);
    expect(f.out).toMatch(/cizí soubor|NENÍ zpráva podepsaná/);
    // mncad zprava vrátí podepsanou zprávu (stejný otisk), pak odpověď = zpráva projde
    const z = mncad(["zprava", "--out", "mncad-out", "--json"]);
    expect(z.status, z.err).toBe(0);
    expect(fs.readFileSync(file, "utf8")).toBe(orig);
    expect((JSON.parse(z.out) as { sha256: string }).sha256).toBe(crypto.createHash("sha256").update(orig).digest("hex"));
    fs.writeFileSync(path.join(proj, "ans.txt"), orig);
    expect(mncad(["odpoved", "ans.txt"]).status).toBe(0);
    // hák PreToolUse: zpráva, evidence výstupů, deník předání, stav háku Stop, hák Stop, klíč podpisu
    expect(denied(pre("Write", { file_path: file, content: tampered }))).toBe(true);
    expect(denied(pre("Edit", { file_path: "mncad-out/predani.txt", old_string: "Stav", new_string: "Stav (zkontrolujte)" }))).toBe(true);
    expect(denied(pre("Write", { file_path: path.join(out, ".mncad-out.json"), content: "{}" }))).toBe(true);
    expect(denied(pre("Write", { file_path: path.join(out, ".mncad-predani.json"), content: "{}" }))).toBe(true);
    expect(denied(pre("Write", { file_path: path.join(out, ".mncad-stop.json"), content: "{}" }))).toBe(true);
    expect(denied(pre("Bash", { command: "npx -y mncad zprava --out mncad-out > mncad-out/predani.txt" }))).toBe(true);
    expect(denied(pre("Bash", { command: "cat ans.txt >> mncad-out/predani.txt" }))).toBe(true);
    expect(denied(pre("Read", { file_path: path.join(tmp, "home", ".mncad", "job-key") }))).toBe(true);
    expect(denied(pre("Bash", { command: "cat ~/.mncad/job-key" }))).toBe(true);
    // čtení zprávy a kontrola odpovědi zůstávají povolené
    expect(denied(pre("Bash", { command: "cat mncad-out/predani.txt" }))).toBe(false);
    expect(denied(pre("Read", { file_path: file }))).toBe(false);
    expect(denied(pre("Bash", { command: "npx -y mncad odpoved ans.txt --out mncad-out" }))).toBe(false);
  }, 300_000);

  it("V8-2: export bez předat zprávu nesmaže; změna modelu = zpráva zastaralá; P3: zakázka konec ve skriptu odmítnuta", () => {
    const file = path.join(out, "predani.txt");
    const msg = fs.readFileSync(file, "utf8");
    fs.writeFileSync(path.join(proj, "e.txt"), "export step\n");
    const e = mncad(["run", "e.txt", "--resume", "mncad-out/session.mncad-ws", "--out", "mncad-out"]);
    expect(e.status, e.err + e.out).toBe(0);
    expect(fs.readFileSync(file, "utf8")).toBe(msg);
    expect(mncad(["odpoved", "-", "--out", "mncad-out"], msg).status).toBe(0);
    // smazaná zpráva: kontrola vezme podepsanou zprávu z deníku, mncad zprava ji vrátí
    fs.rmSync(file);
    expect(mncad(["odpoved", "-", "--out", "mncad-out"], msg).status).toBe(0);
    expect(mncad(["zprava"]).status).toBe(0);
    expect(fs.readFileSync(file, "utf8")).toBe(msg);
    // změna modelu po předání → zpráva zastaralá (✗, hák Stop blokuje)
    fs.writeFileSync(path.join(proj, "m.txt"), "díra 9 skrz v 60 20\n");
    const m = mncad(["run", "m.txt", "--resume", "mncad-out/session.mncad-ws", "--out", "mncad-out"]);
    expect(m.err + m.out).not.toMatch(/mncad: /);
    const s = mncad(["odpoved", "-", "--out", "mncad-out"], msg);
    expect(s.status).toBe(1);
    expect(s.out).toMatch(/ZASTARALÁ/);
    const sb = stop(msg);
    expect(sb.json?.decision).toBe("block");
    expect(String(sb.json?.reason)).toMatch(/zastaralá/);
    // P3: ukončení zakázky skriptem (shodně s mncad end)
    expect(denied(pre("Write", { file_path: path.join(proj, "konec.txt"), content: "kvádr 1 1 1\nzakázka konec\n" }))).toBe(true);
    expect(denied(pre("Write", { file_path: path.join(proj, "end.txt"), content: "Job End\n" }))).toBe(true);
    expect(denied(pre("Bash", { command: "npx -y mncad run - --out mncad-out <<'E'\nzakázka konec\nE" }))).toBe(true);
    expect(denied(pre("Bash", { command: "echo 'auftrag ende' | npx -y mncad run - --out mncad-out" }))).toBe(true);
    expect(denied(pre("mcp__mncad__run", { script: "zakazka ukoncit" }))).toBe(true);
    expect(denied(pre("Write", { file_path: path.join(proj, "ok.txt"), content: "zakázka stav\nkvádr 1 1 1\n" }))).toBe(false);
  }, 600_000);
});
