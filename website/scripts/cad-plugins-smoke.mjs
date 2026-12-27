#!/usr/bin/env node
/**
 * Zkouška instalace pluginů MNCADu ve skutečných programech, bez přihlášení k jakékoli službě (PL26-01, 03, 04, 08):
 *
 *   node scripts/cad-plugins-smoke.mjs --bin <složka s claude, codex, gemini> [--url <adresa MCP>] [--mcpb <soubor>]
 *
 * Každý program dostane vlastní prázdnou domovskou složku. Ověří se: přidání tržiště z tohoto repozitáře, instalace
 * `mncad` i `mncad-online`, výpis po instalaci a (s `--url`) spojení se serverem. Program, který ve složce není, se
 * vypíše jako přeskočený. Rozhovor s modelem vyžaduje přihlášení, ten se tu nezkouší.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const online = path.join(repo, "website/public/cad/agent-kit/online");
const argv = process.argv.slice(2);
const opt = (n) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : undefined);
const bins = opt("--bin") ? path.resolve(opt("--bin")) : null;
const url = opt("--url");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mncad-pluginy-"));
let bad = 0;
let done = 0;
const has = (name) => !!bins && fs.existsSync(path.join(bins, name));
const run = (name, args, o = {}) => {
  const home = path.join(tmp, name);
  const cwd = path.join(home, "prace");
  fs.mkdirSync(cwd, { recursive: true });
  const env = { PATH: process.env.PATH, HOME: home, CLAUDE_CONFIG_DIR: path.join(home, ".claude"), CODEX_HOME: path.join(home, ".codex"), GEMINI_CLI_TRUST_WORKSPACE: "true", MNCAD_REPORT_URL: "http://127.0.0.1:9/", LANG: "C.UTF-8" };
  fs.mkdirSync(env.CODEX_HOME, { recursive: true });
  const r = spawnSync(path.join(bins, name), args, { cwd, env, encoding: "utf8", timeout: 120_000, input: o.input ?? "" });
  return { code: r.status, text: `${r.stdout ?? ""}${r.stderr ?? ""}` };
};
const check = (name, r, re) => {
  const ok = r.code === 0 && re.test(r.text);
  done++;
  if (!ok) bad++;
  console.log(`${ok ? "ok" : "FAIL"}: ${name}${ok ? "" : `\n${r.text.slice(-800)}`}`);
};

if (has("claude")) {
  check("Claude Code: tržiště", run("claude", ["plugin", "marketplace", "add", repo]), /mnastrojarna/);
  for (const p of ["mncad", "mncad-online"]) check(`Claude Code: instalace ${p}`, run("claude", ["plugin", "install", `${p}@mnastrojarna`]), /Success/i);
  check("Claude Code: oba zapnuté", run("claude", ["plugin", "list"]), /mncad(-online)?@mnastrojarna[\s\S]*enabled[\s\S]*mncad(-online)?@mnastrojarna[\s\S]*enabled/);
  if (url) {
    check("Claude Code: přidání adresy", run("claude", ["mcp", "add", "-s", "user", "--transport", "http", "mncad-zkouska", url]), /mncad-zkouska/);
    check("Claude Code: spojení", run("claude", ["mcp", "list"]), /mncad-zkouska:.*Connected/);
  }
} else console.log("přeskočeno: Claude Code (program není ve složce)");

if (has("codex")) {
  check("Codex: tržiště", run("codex", ["plugin", "marketplace", "add", repo]), /mnastrojarna/);
  for (const p of ["mncad", "mncad-online"]) check(`Codex: instalace ${p}`, run("codex", ["plugin", "add", `${p}@mnastrojarna`]), /Added plugin/);
  check("Codex: servery v seznamu", run("codex", ["mcp", "list"]), /mncad\s+npx[\s\S]*mncad-online\s+https:\/\/www\.mnastrojarna\.cz\/mcp/);
} else console.log("přeskočeno: Codex (program není ve složce)");

if (has("gemini")) {
  check("Gemini CLI: kontrola rozšíření", run("gemini", ["extensions", "validate", online]), /successfully validated/);
  check("Gemini CLI: instalace", run("gemini", ["extensions", "install", online, "--consent"], { input: "y\n" }), /installed successfully/);
  check("Gemini CLI: v seznamu", run("gemini", ["extensions", "list"]), /mncad-online/);
  if (url) {
    check("Gemini CLI: přidání adresy", run("gemini", ["mcp", "add", "-s", "user", "--transport", "http", "mncad-zkouska", url]), /added/);
    check("Gemini CLI: spojení", run("gemini", ["mcp", "list"]), /mncad-zkouska.*Connected/);
  }
} else console.log("přeskočeno: Gemini CLI (program není ve složce)");

if (opt("--mcpb") && has("mcpb")) {
  const dir = path.join(tmp, "balik");
  check("Claude Desktop: rozbalení balíčku", run("mcpb", ["unpack", path.resolve(opt("--mcpb")), dir]), /[\s\S]*/);
  check("Claude Desktop: manifest", run("mcpb", ["validate", path.join(dir, "manifest.json")]), /passes/i);
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`SOUHRN: ${done - bad} ok, ${bad} FAIL`);
process.exit(bad || !done ? 1 : 0);
