#!/usr/bin/env node
/**
 * Matice pokrytí příkazů (vlna 25, A18): příkaz × jazyk (cs/en/de) × lidská varianta zadání → prošlo / selhalo / nezkoušeno.
 *
 *   node scripts/cad-matrix.mjs            spustí oba testy s MAT_WRITE=1 a složí testdata/matice/matice.md
 *   node scripts/cad-matrix.mjs --no-run   jen složí matice.md z hotových varianty.json + metamorf.json
 *
 * Zdroje: src/cad/w25mat/mat-matice.test.ts (parser, varianty.json), src/cad/w25mat/mat-metamorf.test.ts
 * (jádro, metamorf.json). Jen syntetická geometrie, žádná zákaznická data. Popis: docs/cad-matice.md.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIR = path.join(ROOT, "testdata/matice");

if (!process.argv.includes("--no-run")) {
  const r = spawnSync("npx", ["vitest", "run", "src/cad/w25mat/mat-matice.test.ts", "src/cad/w25mat/mat-metamorf.test.ts"], {
    cwd: ROOT,
    stdio: "inherit",
    env: { ...process.env, MAT_WRITE: "1" },
  });
  if (r.status !== 0) {
    console.error("cad-matrix: testy neprošly – matice.md se skládá z toho, co testy zapsaly");
    process.exitCode = 1;
  }
}

const read = (f) => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8"));
const v = read("varianty.json");
const m = read("metamorf.json");
const kindOf = (k) => (k.startsWith("synonymum") ? "synonymum" : k.startsWith("překlep") ? "překlep" : k.startsWith("jiné pořadí") ? "jiné pořadí" : k);
const KINDS = [...new Set(v.cells.map((c) => kindOf(c.variant)))];
const cmds = [...new Set(v.cells.map((c) => c.tpl.replace(/\.(cs|en|de)$/, "")))];
const mark = (cells) => (!cells.length ? "·" : cells.some((c) => c.status === "selhalo") ? `✗${cells.filter((c) => c.status === "selhalo").length}` : `✓${cells.length}`);

const L = [];
L.push("# Matice pokrytí příkazů (vlna 25, A18)", "");
L.push("Generováno `node scripts/cad-matrix.mjs` (vitest; nezasahovat ručně). ✓N = N variant prošlo, ✗N = N selhalo, · = varianta pro šablonu nemá smysl.", "");
const tot = (s) => v.cells.filter((c) => c.status === s).length;
L.push(`Parser: ${v.cells.length} buněk – prošlo ${tot("prošlo")}, selhalo ${tot("selhalo")}. Jádro: ${m.checks.length} metamorfních zkoušek – prošlo ${m.checks.filter((c) => c.status === "prošlo").length}, selhalo ${m.checks.filter((c) => c.status === "selhalo").length}.`, "");
L.push("## Šablona × jazyk × druh varianty (parser)", "");
L.push(`| šablona | jazyk | ${KINDS.join(" | ")} |`, `|---|---|${KINDS.map(() => "---").join("|")}|`);
for (const c of cmds)
  for (const lang of ["cs", "en", "de"]) {
    const mine = v.cells.filter((x) => x.tpl === `${c}.${lang}`);
    if (!mine.length) continue;
    L.push(`| ${c} | ${lang} | ${KINDS.map((k) => mark(mine.filter((x) => kindOf(x.variant) === k))).join(" | ")} |`);
  }
L.push("", "## Řádky registru příkazů × jazyk", "");
L.push("| příkaz (registr) | cs | en | de |", "|---|---|---|---|");
const rows = [...new Set(v.registry.map((r) => r.row))];
const tested = rows.filter((r) => v.registry.some((x) => x.row === r && x.status !== "nezkoušeno"));
for (const r of tested) L.push(`| \`${r.replace(/\|/g, "\\|")}\` | ${["cs", "en", "de"].map((lang) => v.registry.find((x) => x.row === r && x.lang === lang)?.status ?? "nezkoušeno").join(" | ")} |`);
L.push("", `Nezkoušeno variantami (jen jednotkové testy parseru): ${rows.length - tested.length} z ${rows.length} řádků registru.`, "");
L.push("## Metamorfní zkoušky na jádře", "", "| id | příkaz | vlastnost | stav |", "|---|---|---|---|");
for (const c of m.checks) L.push(`| ${c.id} | ${c.command} | ${c.property.replace(/\|/g, "\\|")} | ${c.status}${c.detail ? ` – ${c.detail}` : ""} |`);
const bad = v.cells.filter((c) => c.status === "selhalo");
if (bad.length) {
  L.push("", "## Selhané buňky", "", "| šablona | varianta | řádek | detail |", "|---|---|---|---|");
  for (const c of bad) L.push(`| ${c.tpl} | ${c.variant} | \`${c.line.replace(/\n/g, " ⏎ ")}\` | ${c.detail ?? ""} |`);
}
fs.writeFileSync(path.join(DIR, "matice.md"), L.join("\n") + "\n");
console.log(`cad-matrix: ${path.relative(ROOT, path.join(DIR, "matice.md"))} (${v.cells.length} buněk parseru, ${m.checks.length} zkoušek jádra)`);
