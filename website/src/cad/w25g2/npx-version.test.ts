// Vlna 25 kolo 7 (guard2): hák v zakázce pustí `npx mncad@<verze>` jen ve verzi, se kterou zakázka startovala (značka
// `version`, zapisuje `mncad start` / MCP start z package.json svazku), nebo ve verzi balíku nainstalovaného v projektu.
// Jiná verze, `@latest` a rozsahy = odmítnutí `npx-version` + hlášení do fronty (`mncad report --bypass npx-version`).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readJobMarker, writeJobMarker } from "../cli/job-marker";

const WEB = path.resolve(import.meta.dirname, "../../..");
const HOOK_SRC = path.join(WEB, "public", "cad", "agent-kit", "claude", "hooks", "mncad-guard.mjs");
type Verdict = { rule: string; why: string } | null;
type Guard = {
  decide(input: unknown, marker: unknown, env?: Record<string, string | undefined>, home?: string): Verdict;
  mcpServerOk(cfg: unknown, root: string, marker: unknown): boolean;
  runHook(raw: string, env?: Record<string, string | undefined>): string;
};
let guard: Guard;
let P = "";
let HOME = "";
let CLI = "";
const MK = () => ({ root: P, out: path.join(P, "mncad-out"), job: "Z20261212-nv01", cli: CLI, node: process.execPath, version: "0.1.0" });
const d = (command: string, marker: unknown = MK()) => guard.decide({ tool_name: "Bash", tool_input: { command }, cwd: P }, marker, { PATH: "/usr/bin:/bin", HOME }, HOME)?.rule ?? null;

beforeAll(async () => {
  guard = (await import(/* @vite-ignore */ pathToFileURL(HOOK_SRC).href)) as Guard;
  P = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-npxver-")));
  HOME = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-npxver-home-")));
  fs.mkdirSync(path.join(P, "mncad-out"));
  // svazek CLI = zapisovač argumentů (žádná síť): hák jím zařadí hlášení odmítnutí
  const dist = path.join(P, "..", `${path.basename(P)}-dist`);
  fs.mkdirSync(dist, { recursive: true });
  CLI = path.join(dist, "mncad.mjs");
  fs.writeFileSync(CLI, `import fs from "node:fs";\nfs.appendFileSync(${JSON.stringify(path.join(P, "calls.txt"))}, process.argv.slice(2).join(" ") + "\\n");\nconsole.error("ve frontě");\n`);
  fs.writeFileSync(path.join(dist, "package.json"), JSON.stringify({ name: "mncad", version: "0.1.0", bin: { mncad: "mncad.mjs" } }));
});
afterAll(() => {
  for (const x of [P, HOME, CLI && path.dirname(CLI)]) if (x) fs.rmSync(x, { recursive: true, force: true });
});

describe("hák: npx mncad@<verze> jen ve verzi zakázky", () => {
  it("bez verze a s verzí zakázky povoleno", () => {
    expect(d("npx -y mncad run s.txt --out mncad-out")).toBeNull();
    expect(d("npx -y mncad@0.1.0 run s.txt --out mncad-out")).toBeNull();
    expect(d("npx mncad@0.1.0 version")).toBeNull();
  });
  it("jiná verze, @latest, rozsahy a tagy odmítnuty pravidlem npx-version", () => {
    for (const c of ["npx -y mncad@0.0.1 run s.txt --out mncad-out", "npx -y mncad@latest version", "npx mncad@^0.1.0 version", "npx mncad@~0.1.0 version", "npx mncad@0.1 version", "npx mncad@0.1.1 version", "npx mncad@next version", "npx --yes mncad@0.2.0-beta version"])
      expect(d(c), c).toBe("npx-version");
  });
  it("značka bez verze (starší start) pustí jen balík nainstalovaný v projektu", () => {
    const old = { ...MK(), version: "" };
    expect(d("npx -y mncad@0.1.0 version", old)).toBe("npx-version");
    expect(d("npx -y mncad version", old)).toBeNull();
    const nm = path.join(P, "node_modules", "mncad");
    fs.mkdirSync(nm, { recursive: true });
    fs.writeFileSync(path.join(nm, "package.json"), JSON.stringify({ name: "mncad", version: "0.2.0", bin: { mncad: "mncad.mjs" } }));
    try {
      expect(d("npx -y mncad@0.2.0 version", old)).toBeNull(); // nainstalovaný balík
      expect(d("npx -y mncad@0.2.0 version")).toBeNull();
      expect(d("npx -y mncad@0.3.0 version")).toBe("npx-version");
    } finally {
      fs.rmSync(path.join(P, "node_modules"), { recursive: true, force: true });
    }
  });
  it("MCP server v .mcp.json s cizí verzí není ověřený MNCAD", () => {
    expect(guard.mcpServerOk({ command: "npx", args: ["-y", "mncad", "mcp"] }, P, MK())).toBe(true);
    expect(guard.mcpServerOk({ command: "npx", args: ["-y", "mncad@0.1.0", "mcp"] }, P, MK())).toBe(true);
    expect(guard.mcpServerOk({ command: "npx", args: ["-y", "mncad@0.0.1", "mcp"] }, P, MK())).toBe(false);
    expect(guard.mcpServerOk({ command: "npx", args: ["-y", "mncad@latest", "mcp"] }, P, MK())).toBe(false);
  });
  it("odmítnutí se zařadí do fronty hlášení (mncad report --bypass npx-version)", () => {
    fs.writeFileSync(path.join(P, ".mncad-zakazka.json"), JSON.stringify({ v: 1, kind: "model", file: path.join(P, "mncad-out", "D.mncad"), started: "2026-12-12T00:00:00Z", ...MK() }));
    try {
      const out = guard.runHook(JSON.stringify({ tool_name: "Bash", tool_input: { command: "npx -y mncad@0.0.1 run s.txt --out mncad-out" }, cwd: P }), { PATH: process.env.PATH, HOME, MNCAD_REPORT_URL: "http://127.0.0.1:9/" });
      expect(JSON.parse(out).hookSpecificOutput.permissionDecision).toBe("deny");
      expect(out).toMatch(/npx-version/);
      expect(fs.readFileSync(path.join(P, "calls.txt"), "utf8")).toMatch(/^report --bypass npx-version --tool Bash --target cmd-npx --out /m);
    } finally {
      fs.rmSync(path.join(P, ".mncad-zakazka.json"), { force: true });
    }
  });
  it("mncad start zapíše do značky verzi balíku vedle svazku CLI", () => {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "mncad-npxver-mk-"));
    try {
      writeJobMarker(cwd, { job: "Z1", kind: "model", out: cwd, file: path.join(cwd, "a.mncad"), cli: CLI, node: process.execPath, started: "x" });
      expect(readJobMarker(cwd)?.version).toBe("0.1.0");
    } finally {
      fs.rmSync(cwd, { recursive: true, force: true });
    }
  });
});
