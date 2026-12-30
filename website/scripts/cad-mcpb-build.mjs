#!/usr/bin/env node
/**
 * Rozšíření pro Claude Desktop (vlna 26, PL26-02): balík `.mcpb` = zip s manifestem (public/cad/agent-kit/claude-desktop) a celým
 * MCP serverem MCADu z distribuce CLI. Člověk na něj poklepe, nic dalšího neinstaluje: Node má Desktop vlastní a soubory jsou uvnitř.
 *   node scripts/cad-mcpb-build.mjs [složka distribuce] [výstup.mcpb]      (jinak nejnovější public/cad/cli/<verze> → public/cad/cli/mcad.mcpb)
 * Balík není podepsaný (podpis chce certifikát vydaný firmě) – Desktop to při instalaci sám napíše.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { zipSync } from "fflate";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const KIT = path.join(ROOT, "public", "cad", "agent-kit", "claude-desktop");

export function buildMcpb({ dist, out, log = console.log }) {
  const read = (f) => new Uint8Array(fs.readFileSync(f));
  const version = JSON.parse(fs.readFileSync(path.join(dist, "package.json"), "utf8")).version;
  const manifest = JSON.parse(fs.readFileSync(path.join(KIT, "manifest.json"), "utf8"));
  manifest.version = version;
  const files = {
    "manifest.json": new TextEncoder().encode(JSON.stringify(manifest, null, 2) + "\n"),
    "icon.png": read(path.join(KIT, "icon.png")),
    "server/index.mjs": read(path.join(KIT, "server", "index.mjs")),
  };
  for (const f of ["mcad.mjs", "replicad_single.wasm", "fonts/Roboto-Regular.ttf", ...fs.readdirSync(path.join(dist, "fonts")).map((f) => `fonts/${f}`).filter((f) => f !== "fonts/Roboto-Regular.ttf"), "package.json", "agent-kit/claude/hooks/mcad-guard.mjs", "agent-kit/claude/hooks/mcad-stop.mjs"]) files[`server/${f}`] = read(path.join(dist, f));
  for (const f of ["LICENSE.txt", "THIRD_PARTY_LICENSES.txt"]) files[f] = read(path.join(dist, f));
  const zip = zipSync(files, { level: 9, mtime: new Date("2026-01-01T00:00:00Z") });
  fs.writeFileSync(out, zip);
  log(`[cad-mcpb] ${path.relative(ROOT, out)}: ${zip.length} B, verze ${version}`);
  return { version, bytes: zip.length };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.join(ROOT, "public", "cad", "cli");
  const dist = process.argv[2] ?? path.join(root, JSON.parse(fs.readFileSync(path.join(root, "latest.json"), "utf8")).version);
  buildMcpb({ dist, out: process.argv[3] ?? path.join(root, "mcad.mcpb") });
}
