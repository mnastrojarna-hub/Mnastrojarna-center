/**
 * Otisk části programu, která počítá tvary dílů (VE28-08): stavba dílu, síť, formát uloženého tvaru, jádro OCCT. Tvar uložený
 * v souboru `.mcad` platí, dokud se otisk nezmění – nová verze webu, která se tvarů netýká, tak nenutí velkou sestavu znovu
 * stavět. Bere všechny soubory, na které se od vstupů dá dojít přes import (i dynamický); překlady (i18n) tvar nemění.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ENTRIES = ["src/cad/build.ts", "src/cad/asm-kernel.ts", "src/cad/w26vykon/lite.ts"];
const PACKAGES = ["replicad", "replicad-opencascadejs"];
const RE = /(?:^\s*(?:import|export)\s+(?!type\b)(?:[^"';]*?\sfrom\s*)?|\bimport\(\s*)["']([^"']+)["']/gm;

const fileOf = (f) => ["", ".ts", ".tsx", ".mjs", ".js", "/index.ts"].map((e) => f + e).find((x) => fs.existsSync(x) && fs.statSync(x).isFile());

export function shapeSources(web = WEB) {
  const seen = new Set();
  const go = (f) => {
    if (!f || seen.has(f) || /[\\/]cad[\\/]i18n[\\/]/.test(f)) return;
    seen.add(f);
    if (!/\.(tsx?|m?js)$/.test(f)) return;
    for (const m of fs.readFileSync(f, "utf8").matchAll(RE)) {
      const q = m[1];
      if (q.startsWith("@/")) go(fileOf(path.join(web, "src", q.slice(2))));
      else if (q.startsWith(".")) go(fileOf(path.join(path.dirname(f), q)));
    }
  };
  for (const e of ENTRIES) go(fileOf(path.join(web, e)));
  return [...seen].map((f) => path.relative(web, f).split(path.sep).join("/")).sort();
}

export function shapeStamp(web = WEB) {
  const files = shapeSources(web);
  if (!files.length) return ""; // kopie jen s nastavením webu (zkoušky .htaccess) – platí verze programu
  const h = crypto.createHash("sha256");
  for (const f of files) h.update(f).update("\0").update(fs.readFileSync(path.join(web, f), "utf8").replace(/\r\n/g, "\n")).update("\0");
  for (const p of PACKAGES) h.update(p).update(JSON.parse(fs.readFileSync(path.join(web, "node_modules", p, "package.json"), "utf8")).version);
  return `t-${h.digest("hex").slice(0, 12)}`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(shapeStamp(), shapeSources().length, "souborů");
