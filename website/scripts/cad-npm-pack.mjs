#!/usr/bin/env node
/**
 * Balík `mncad` pro npm (vlna 25, kit – plán 4c.1: `npx mncad`). NEZVEŘEJŇUJE – jen připraví a zabalí:
 *
 *   node scripts/cad-npm-pack.mjs [--dist public/cad/cli/<verze>] [--version 0.1.0] [--out DIR]
 *
 * Vezme sestavenou distribuci CLI (scripts/cad-cli-build.mjs: mncad.mjs, replicad_single.wasm, fonts/, agent-kit/,
 * README.md, licence), nastaví verzi pro registr (výchozí BASE_VERSION bez obsahového otisku – verze s otiskem je
 * předběžná a `npx mncad` by ji nevybral jako latest) a spustí `npm pack`. Výstup: <out>/mncad-<verze>.tgz.
 *
 * Zveřejnění dělá majitel ručně: `npm publish <tgz> --access public` (vyžaduje účet npm – tajemství se sem nepíše).
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { BASE_VERSION, ROOT } from "./cad-cli-build.mjs";

const argv = process.argv.slice(2);
const opt = (n, d) => {
  const i = argv.indexOf(n);
  return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : d;
};
const cliRoot = path.join(ROOT, "public", "cad", "cli");
let dist = opt("--dist", "");
if (!dist) {
  const latest = JSON.parse(fs.readFileSync(path.join(cliRoot, "latest.json"), "utf8"));
  dist = path.join(cliRoot, latest.version);
}
dist = path.resolve(dist);
const version = opt("--version", BASE_VERSION);
if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) throw new Error(`neplatná verze ${version}`);
const out = path.resolve(opt("--out", path.join(ROOT, "public", "cad", "cli")));
const pkg = JSON.parse(fs.readFileSync(path.join(dist, "package.json"), "utf8"));
const stage = fs.mkdtempSync(path.join(os.tmpdir(), "mncad-npm-"));
try {
  for (const f of pkg.files) fs.cpSync(path.join(dist, f), path.join(stage, f), { recursive: true });
  const build = pkg.version;
  const npmPkg = { ...pkg, version, mncadBuild: build, repository: { type: "git", url: "https://www.mnastrojarna.cz/cad" }, bugs: { url: "https://www.mnastrojarna.cz/cad/report/" } };
  fs.writeFileSync(path.join(stage, "package.json"), JSON.stringify(npmPkg, null, 2) + "\n");
  fs.mkdirSync(out, { recursive: true });
  const res = JSON.parse(execFileSync("npm", ["pack", "--json", "--pack-destination", out], { cwd: stage, encoding: "utf8", env: { ...process.env, npm_config_update_notifier: "false" } }));
  const r = res[0];
  console.log(`[npm-pack] ${path.join(out, r.filename)} – ${r.entryCount} souborů, ${r.size} B (sestavení ${build}, verze ${version}); nezveřejněno`);
  for (const f of r.files) if (!/^(mncad\.mjs|replicad_single\.wasm|fonts\/|agent-kit\/|THIRD_PARTY_LICENSES\.txt|README\.(txt|md)|package\.json)/.test(f.path)) throw new Error(`neočekávaný soubor v balíku: ${f.path}`);
} finally {
  fs.rmSync(stage, { recursive: true, force: true });
}
