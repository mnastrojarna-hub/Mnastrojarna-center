#!/usr/bin/env node
/**
 * Zkouška MCP serveru `mncad mcp` skutečným klientem přes stdio (vlna 25, kit):
 *
 *   node scripts/cad-mcp-smoke.mjs [--cmd "<příkaz serveru>"] --dir <prázdná pracovní složka>
 *
 * Výchozí příkaz serveru je `mncad mcp --out mncad-out` (balík nainstalovaný z tarballu: `npx mncad`), jinak např.
 * `--cmd "node /cesta/mncad.mjs mcp --out mncad-out"`. Postup: initialize (pravidla v `instructions`), tools/list,
 * start, run (syntetický kvádr), stav, export STEP, nahlasit, chybný příkaz (✗ s radou). Každá odpověď nástroje musí
 * končit řádky J / P a otiskem MNCAD-RULES. Hlášení NIKDY neodejdou ven: bez vlastního MNCAD_REPORT_URL se nastaví
 * zavřený místní port (hlášení zůstanou ve frontě `mncad-out/mncad-reports.json`).
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";

const argv = process.argv.slice(2);
const opt = (n, d) => {
  const i = argv.indexOf(n);
  return i >= 0 ? argv[i + 1] : d;
};
const dir = path.resolve(opt("--dir", "."));
const cmd = opt("--cmd", "mncad mcp --out mncad-out");
fs.mkdirSync(dir, { recursive: true });
const env = { ...process.env, MNCAD_REPORT_URL: process.env.MNCAD_REPORT_URL || "http://127.0.0.1:9/", MNCAD_LANG: "cs" };
for (const k of ["VITEST", "NODE_ENV", "CI", "MNCAD_E2E"]) delete env[k];
const child = spawn(cmd, { cwd: dir, env, shell: true, stdio: ["pipe", "pipe", "pipe"] });
let stderr = "";
child.stderr.on("data", (c) => (stderr += c));
const pending = new Map();
let nextId = 1;
readline.createInterface({ input: child.stdout }).on("line", (l) => {
  let m;
  try {
    m = JSON.parse(l);
  } catch {
    fail(`na stdout není JSON: ${l.slice(0, 200)}`);
  }
  const p = pending.get(m.id);
  if (p) {
    pending.delete(m.id);
    p(m);
  }
});
const rpc = (method, params) =>
  new Promise((resolve, reject) => {
    const id = nextId++;
    const t = setTimeout(() => reject(new Error(`časový limit ${method}`)), 240_000);
    pending.set(id, (m) => {
      clearTimeout(t);
      resolve(m);
    });
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
const results = [];
function fail(msg) {
  console.error(`FAIL: ${msg}\n--- stderr serveru ---\n${stderr.slice(-3000)}`);
  child.kill();
  process.exit(1);
}
function check(name, cond, detail = "") {
  results.push({ name, ok: !!cond });
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${detail ? ` – ${detail}` : ""}`);
  if (!cond) fail(name);
}
const textOf = (m) => m.result?.content?.map((c) => c.text).join("\n") ?? "";
const tailOk = (t) => {
  const l = t.trimEnd().split("\n");
  return /^J job=\S+/.test(l.at(-3) ?? "") || l.slice(-8).some((x) => /^J job=/.test(x)) ? /^MNCAD-RULES [0-9a-f]{8} · https:/.test(l.at(-1)) && l.some((x) => /^P \S/.test(x)) : false;
};
const call = async (name, args) => {
  const m = await rpc("tools/call", { name, arguments: args });
  if (m.error) fail(`${name}: ${JSON.stringify(m.error)}`);
  return { m, text: textOf(m), isError: !!m.result?.isError };
};

const init = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "mncad-smoke", version: "1" } });
check("initialize: instructions = pravidla", /PRAVIDLA MNCAD/.test(init.result?.instructions ?? "") && /MNCAD-RULES [0-9a-f]{8}/.test(init.result.instructions), init.result?.serverInfo?.version);
child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
const list = await rpc("tools/list", {});
const names = (list.result?.tools ?? []).map((t) => t.name).sort().join(",");
check("tools/list", names === "export,kontrola,live,nahlasit,odpoved,predat,run,sdilet,start,stav,vykres,vyrobitelnost", names);
const st = await call("start", { kind: "model", title: "Zkusebni deska" });
check("start: zakázka, pravidla, kapitoly, hlavička", /zakázka Z\d{8}-\w{4} začata/.test(st.text) && /PRAVIDLA MNCAD/.test(st.text) && tailOk(st.text) && !st.isError);
check("start: značka zakázky", fs.existsSync(path.join(dir, ".mncad-zakazka.json")));
const run = await call("run", { script: "kvádr 40 30 10\ndíra 6 skrz v 20 15" });
check("run: protokol OK + hlavička", /^MNCAD\/1 OK/m.test(run.text) && /valid=1/.test(run.text) && tailOk(run.text), run.text.split("\n")[0]);
const stav = await call("stav", {});
check("stav: deník zakázky + hlavička", /job=Z\d{8}-\w{4}/.test(stav.text) && tailOk(stav.text));
const ex = await call("export", { formats: "step,mncad" });
const outDir = path.join(dir, "mncad-out");
const steps = fs.readdirSync(outDir).filter((f) => /\.step$/i.test(f));
check("export: STEP ve výstupní složce + hlavička", steps.length >= 1 && tailOk(ex.text), steps.join(","));
const bad = await call("run", { script: "zaoblit hrana-neexistuje 2" });
check("run s chybou: isError, ✗/STOP s radou ? a hlavička", bad.isError && /✗|STOP/.test(bad.text) && /^\? \S+/m.test(bad.text) && tailOk(bad.text), bad.isError ? "" : bad.text.slice(0, 1500));
const rep = await call("nahlasit", { text: "zkouška kitu – syntetický zádrhel" });
check("nahlasit: ve frontě + hlavička", /fronty|frontě|nahlášen/.test(rep.text) && tailOk(rep.text));
const q = JSON.parse(fs.readFileSync(path.join(outDir, "mncad-reports.json"), "utf8"));
check("fronta hlášení: ✗ + zádrhel (bez odeslání)", q.queue.length >= 2 && q.queue.every((x) => x.request.p_report.source === "cli"), `ve frontě ${q.queue.length}`);
child.stdin.end();
const code = await new Promise((r) => child.on("exit", (c) => r(c)));
check("konec vstupu = konec serveru (kód 0)", code === 0, String(code));
console.log(`\n${results.length}/${results.length} kontrol prošlo`);
