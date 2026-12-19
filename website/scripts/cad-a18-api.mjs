#!/usr/bin/env node
/**
 * Vlna 25, stopa a18 (A18, plán kap. 4b): matice modelovacích příkazů – cesty CLI (`mncad run`) a MCP (`mncad mcp`
 * přes stdio, nástroj `run`) na sestaveném svazku CLI. Každý scénář (scripts/cad-a18-lib.mjs) se spustí kanonicky
 * česky, anglicky a německy; výsledek (objem, obálka, plochy, hrany, tělesa, strom prvků) se porovná s referencí
 * textové cesty (testdata/matice/a18-text.json, vitest src/cad/w25a18/a18-parity.test.ts).
 *
 *   node scripts/cad-a18-api.mjs --cli <public/cad/cli/<verze>/mncad.mjs> --out <prázdná složka> [--json <výstup.json>]
 *
 * Hlášení NIKDY neodejdou ven: MNCAD_REPORT_URL je vždy zavřený místní port (zůstanou ve frontě výstupní složky).
 * Jen syntetická geometrie. Kód 1 = aspoň jedna buňka selhala.
 */
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import { SCENARIOS, fmtMetrics, parseKv, parseMetrics, sameKv, sameMetrics, scriptFor } from "./cad-a18-lib.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const opt = (n, d) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : d);
const cli = path.resolve(opt("--cli", ""));
const out = path.resolve(opt("--out", "a18-api"));
const jsonOut = opt("--json", path.join(out, "a18-api.json"));
if (!fs.existsSync(cli)) {
  console.error("cad-a18-api: chybí --cli <mncad.mjs> (node scripts/cad-cli-build.mjs)");
  process.exit(2);
}
fs.mkdirSync(out, { recursive: true });
const env = { ...process.env, MNCAD_REPORT_URL: "http://127.0.0.1:9/", MNCAD_LANG: "cs" };
for (const k of ["VITEST", "NODE_ENV", "CI", "MNCAD_E2E"]) delete env[k];
const ref = JSON.parse(fs.readFileSync(path.join(ROOT, "testdata/matice/a18-text.json"), "utf8"));
const refOf = (id) => ref.scenarios.find((x) => x.id === id)?.ref ?? null;

const cells = [];
const cell = (id, p, lang, line, m, kv = false) => {
  const c = kv ? sameKv(m, refOf(id)) : sameMetrics(m, refOf(id));
  const ok = c.ok && !m.errors.length;
  const short = kv ? `V=${m.V} F=${m.faces} E=${m.edges} S=${m.solids} prvků=${m.feat}` : fmtMetrics(m);
  cells.push({ id, path: p, lang, line, status: ok ? "prošlo" : "selhalo", detail: ok ? short : [...m.errors, ...c.diff].join(" | ").slice(0, 400) });
  console.log(`${ok ? "ok  " : "FAIL"} ${p} ${lang} ${id}${ok ? "" : ` – ${cells.at(-1).detail}`}`);
};

// ── CLI: mncad run <skript> --full ──
for (const s of SCENARIOS) {
  for (const lang of ["cs", "en", "de"]) {
    const dir = path.join(out, "cli", `${s.id}-${lang}`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "skript.txt"), scriptFor(s, s.cmd[lang]) + "\n");
    const r = spawnSync(process.execPath, [cli, "run", "skript.txt", "--full", "--formats", "none", "--out", "mncad-out"], { cwd: dir, env, encoding: "utf8", timeout: 300_000 });
    fs.writeFileSync(path.join(dir, "stdout.txt"), `${r.stdout}\n--- stderr ---\n${r.stderr}`);
    cell(s.id, "CLI", lang, s.cmd[lang], parseMetrics(r.stdout));
  }
}

// ── MCP: jeden server přes stdio, nástroj run (strict:false – ⚠ nezastaví měření); úsporný protokol → parseKv ──
const mdir = path.join(out, "mcp");
fs.mkdirSync(mdir, { recursive: true });
const child = spawn(process.execPath, [cli, "mcp", "--out", "mncad-out"], { cwd: mdir, env, stdio: ["pipe", "pipe", "pipe"] });
let stderr = "";
child.stderr.on("data", (c) => (stderr += c));
const pending = new Map();
let nextId = 1;
readline.createInterface({ input: child.stdout }).on("line", (l) => {
  let m;
  try {
    m = JSON.parse(l);
  } catch {
    console.error(`MCP: na stdout není JSON: ${l.slice(0, 200)}`);
    return;
  }
  pending.get(m.id)?.(m);
  pending.delete(m.id);
});
const rpc = (method, params) =>
  new Promise((resolve, reject) => {
    const id = nextId++;
    const t = setTimeout(() => reject(new Error(`MCP časový limit ${method}`)), 300_000);
    pending.set(id, (m) => {
      clearTimeout(t);
      resolve(m);
    });
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
try {
  await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "a18-matrix", version: "1" } });
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
  let n = 0;
  for (const s of SCENARIOS) {
    for (const lang of ["cs", "en", "de"]) {
      // neutrální název (pokyn v názvu dílu, např. „srazit“, kontrola stylu správně odmítne)
      const script = `nový díl "Zkouska ${++n}" nový\n${scriptFor(s, s.cmd[lang])}`;
      const m = await rpc("tools/call", { name: "run", arguments: { script, strict: false } });
      const text = (m.result?.content ?? []).map((c) => c.text).join("\n");
      fs.writeFileSync(path.join(mdir, `${s.id}-${lang}.txt`), text);
      cell(s.id, "MCP", lang, s.cmd[lang], parseKv(text), true);
    }
  }
} catch (e) {
  console.error(`MCP: ${e.message}\n${stderr.slice(-2000)}`);
  cells.push({ id: "*", path: "MCP", lang: "-", line: "-", status: "selhalo", detail: e.message });
} finally {
  child.stdin.end();
  child.kill();
}

const bad = cells.filter((c) => c.status === "selhalo");
fs.writeFileSync(jsonOut, JSON.stringify({ generated: `node scripts/cad-a18-api.mjs --cli ${path.basename(path.dirname(cli))}/mncad.mjs`, cells }, null, 1) + "\n");
console.log(`\nCLI + MCP: ${cells.length} buněk, prošlo ${cells.length - bad.length}, selhalo ${bad.length} → ${jsonOut}`);
process.exitCode = bad.length ? 1 : 0;
