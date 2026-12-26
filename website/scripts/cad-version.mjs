#!/usr/bin/env node
/**
 * Verze MNCADu: git × nasazený web × npm (vlna 26, M26-02). `public/cad/cli/latest.json` je v .gitignore, v čistém klonu proto chybí –
 * verze gitu se tu počítá ze zdrojového stromu stejně jako při sestavení (otisk svazku CLI a WASM).
 *   node scripts/cad-version.mjs [--json]      kód 0 = všechny tři stejné, 1 = liší se, 2 = web nebo npm se nepodařilo zjistit
 */
import crypto from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BASE_VERSION, bundle } from "./cad-cli-build.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export async function treeVersion() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mncad-tree-"));
  try {
    const f = path.join(dir, "mncad.mjs");
    await bundle({ outFile: f });
    const req = createRequire(path.join(ROOT, "package.json"));
    const wasm = path.join(path.dirname(req.resolve("replicad-opencascadejs/package.json")), "dist", "replicad_single.wasm");
    return `${BASE_VERSION}-${crypto.createHash("sha256").update(Buffer.concat([fs.readFileSync(f), fs.readFileSync(wasm)])).digest("hex").slice(0, 8)}`;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const get = async (url, pick) => {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { "cache-control": "no-cache" } });
    return r.ok ? (pick(await r.json()) ?? null) : null;
  } catch {
    return null;
  }
};

export function report({ git, web, npm }) {
  const no = "nezjištěno";
  const lines = [`git (tento strom): ${git}`, `web (nasazeno):    ${web ?? no}`, `npm (latest):      ${npm ?? no}`];
  if (web && web !== git) lines.push("→ web běží jinou verzí než tento strom: nasadit (workflow nasazení webu)");
  if (npm && npm !== git) lines.push("→ npm má jinou verzi než tento strom: vydat (workflow npm-publish)");
  return { lines, code: !web || !npm ? 2 : web === git && npm === git ? 0 : 1 };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const v = {
    git: await treeVersion(),
    web: await get(`https://www.mnastrojarna.cz/cad/cli/latest.json?t=${Date.now()}`, (j) => j.version),
    npm: await get("https://registry.npmjs.org/mncad/latest", (j) => j.version),
  };
  const r = report(v);
  console.log(process.argv.includes("--json") ? JSON.stringify({ ...v, code: r.code }) : r.lines.join("\n"));
  process.exitCode = r.code;
}
