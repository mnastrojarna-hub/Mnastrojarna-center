#!/usr/bin/env node
/**
 * Výpočetní server (vlna 28, SV28-01) jako jedna složka bez závislostí: `server.mjs` a vedle něj `cad/` = totéž CLI, které se
 * rozdává uživatelům (stejný program = stejný výsledek jako na webu a v příkazové řádce).
 *
 *   node scripts/cad-server-build.mjs [--out server/dist] [--cli složka sestaveného CLI]
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { BASE_VERSION, bundle, ROOT } from "./cad-cli-build.mjs";

const VERSION = /^\d+\.\d+\.\d+-[0-9a-f]{8}$/;
export async function buildServer({ out, cli }) {
  const base = path.join(ROOT, "public", "cad", "cli");
  const from = cli ?? (fs.existsSync(base) ? fs.readdirSync(base).filter((d) => VERSION.test(d)).map((d) => path.join(base, d)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0] : undefined);
  if (!from) throw new Error("chybí sestavené CLI – nejdřív node scripts/cad-cli-build.mjs");
  const version = path.basename(from).match(VERSION)?.[0] ?? `${BASE_VERSION}-dev`;
  fs.mkdirSync(path.join(out, "cad"), { recursive: true });
  const r = await bundle({ outFile: path.join(out, "server.mjs"), banner: "", entryCode: `import { main } from ${JSON.stringify(path.join(ROOT, "server", "main.ts"))};\nvoid main(process.argv.slice(2), ${JSON.stringify(version)});\n` });
  for (const f of ["mcad.mjs", "replicad_single.wasm", "package.json", "fonts", "THIRD_PARTY_LICENSES.txt", "LICENSE.txt"]) fs.cpSync(path.join(from, f), path.join(out, "cad", f), { recursive: true });
  return { version, bytes: r.bytes, modules: r.moduleIds.length, externals: r.externals };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const opt = (n) => {
    const i = process.argv.indexOf(`--${n}`);
    return i < 0 ? undefined : path.resolve(process.argv[i + 1]);
  };
  const out = opt("out") ?? path.join(ROOT, "server", "dist");
  const r = await buildServer({ out, cli: opt("cli") });
  process.stdout.write(`[cad-server] ${path.relative(ROOT, out)}: server.mjs ${r.bytes} B, CLI ${r.version}, ${r.modules} modulů\n`);
}
