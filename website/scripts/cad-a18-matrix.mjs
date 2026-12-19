#!/usr/bin/env node
/**
 * Vlna 25, stopa a18 (A18): složí matici příkazů × cest z naměřených výsledků.
 *
 *  - testdata/matice/a18-text.json      – textová cesta (vitest a18-parity: cs, en, de, lidské zadání, překlepy → ✗ s radou)
 *  - testdata/matice/a18-api.json       – CLI `mncad run` a MCP `run` (scripts/cad-a18-api.mjs)
 *  - testdata/matice/a18-gui.json       – GUI a window.mncad.run v produkčním buildu (e2e/cad-w25-a18.e2e.cjs)
 *  - testdata/matice/a18-inventory.json – inventář všech příkazů a ovládacích prvků se zařazením (vitest a18-inventory)
 *
 *   node scripts/cad-a18-matrix.mjs [--out testdata/matice/a18-matice.md]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SCENARIOS } from "./cad-a18-lib.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const out = path.resolve(argv.includes("--out") ? argv[argv.indexOf("--out") + 1] : path.join(ROOT, "testdata/matice/a18-matice.md"));
const rd = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, "testdata/matice", f), "utf8"));
const text = rd("a18-text.json");
const api = rd("a18-api.json");
const gui = rd("a18-gui.json");
const inv = rd("a18-inventory.json");

const COLS = ["text cs", "text en", "text de", "lidské", "překlep ✗", "GUI", "window.mncad", "CLI cs/en/de", "MCP cs/en/de"];
const NA = "neaplikovatelné";
const mark = (cells) => (!cells.length ? "–" : cells.every((c) => c.status === NA) ? "n/a" : cells.every((c) => c.status === "prošlo") ? `✓${cells.length > 1 ? ` ${cells.length}` : ""}` : `✗ ${cells.filter((c) => c.status !== "prošlo").length}/${cells.length}`);
const rows = [];
let filled = 0;
let green = 0;
let na = 0;
const fails = [];
const naRows = [];
for (const s of SCENARIOS) {
  const t = text.scenarios.find((x) => x.id === s.id)?.cells ?? [];
  const by = {
    "text cs": t.filter((c) => c.path === "text-cs"),
    "text en": t.filter((c) => c.path === "text-en"),
    "text de": t.filter((c) => c.path === "text-de"),
    lidské: t.filter((c) => c.path === "lidské"),
    "překlep ✗": t.filter((c) => c.path === "překlep"),
    GUI: gui.results.filter((c) => c.id === s.id && c.path === "GUI"),
    "window.mncad": gui.results.filter((c) => c.id === s.id && c.path === "API (window.mncad)"),
    "CLI cs/en/de": api.cells.filter((c) => c.id === s.id && c.path === "CLI"),
    "MCP cs/en/de": api.cells.filter((c) => c.id === s.id && c.path === "MCP"),
  };
  for (const k of COLS) {
    // kolo 9 (a18b): zdůvodněná nepoužitelnost (scénář `noGui`, e2e zapíše „neaplikovatelné“) se nepočítá do jmenovatele
    if (by[k].length && by[k].every((c) => c.status === NA)) {
      na++;
      naRows.push(`\`${s.id}\` · ${k} – ${by[k][0].detail ?? s.noGui ?? ""}`);
      continue;
    }
    if (by[k].length) filled++;
    if (by[k].length && by[k].every((c) => c.status === "prošlo")) green++;
    for (const c of by[k]) if (c.status !== "prošlo") fails.push(`${s.id} · ${k} · ${c.line ?? ""} → ${c.detail ?? c.status}`);
  }
  const ref = text.scenarios.find((x) => x.id === s.id)?.ref;
  rows.push(`| ${s.title} | \`${s.cmd.cs.replace(/\n/g, " ⏎ ")}\` | ${COLS.map((k) => mark(by[k])).join(" | ")} | ${ref ? `${ref.V.toFixed(3)} · ${ref.faces}/${ref.edges} · ${ref.solids} · ${ref.tree.join(",")}` : "–"} |`);
}
const total = SCENARIOS.length * COLS.length - na;
const extra = gui.results.filter((c) => !SCENARIOS.some((s) => s.id === c.id) && c.path === "GUI");
const pct = (a, b) => `${((100 * a) / Math.max(1, b)).toFixed(1)} %`;

// pokrytí inventáře
const cmds = Object.entries(inv.commands);
const model = cmds.filter(([, v]) => v.cat === "model");
const modelCov = model.filter(([, v]) => v.scenarios.length);
const byCat = {};
for (const [, v] of cmds) byCat[v.cat] = (byCat[v.cat] ?? 0) + 1;
const ctrls = Object.entries(inv.controls);
const ctrlCat = {};
for (const [, v] of ctrls) ctrlCat[v.cat] = (ctrlCat[v.cat] ?? 0) + 1;
const tvorba = ctrls.filter(([, v]) => v.cat === "model");
const tvorbaCov = tvorba.filter(([, v]) => v.scenarios?.length);

const md = `# Matice příkazů A18 – text × GUI × API (CLI / MCP)

Vlna 25, stopa a18. Generováno \`node scripts/cad-a18-matrix.mjs\` z naměřených výsledků
(\`testdata/matice/a18-{text,api,gui,inventory}.json\`). Jen syntetické díly.

Každá buňka porovnává **výsledek**, ne jen nepřítomnost chyby: objem (rel. 1e-6), obálku (1e-2 mm), počet ploch,
hran, těles a strom prvků (typy v pořadí) s referencí kanonického českého zápisu. MCP odpovídá úsporným protokolem
(rozpočet 2048 B bez lidských detailů) – tam se objem porovná v přesnosti tisku (cm³ na 3 desetinná místa), obálka
ze \`min=\`/\`max=\` a místo typů stromu jeho délka (\`feat=\`). Sloupec „překlep ✗“ = překlep musí skončit ✗ s radou
a strom musí zůstat beze změny (nikdy tiše jiný výsledek).

## Modelovací příkazy (${SCENARIOS.length} scénářů × ${COLS.length} cest)

Vyplněno ${filled}/${total} buněk (${pct(filled, total)}), zelených ${green}/${total} (${pct(green, total)})${na ? `; ${na} buněk zdůvodněně neaplikovatelných (mimo jmenovatel, viz níže)` : ""}.

| scénář | kanonický zápis | ${COLS.join(" | ")} | reference V · F/E · tělesa · strom |
|---|---|${COLS.map(() => "---").join("|")}|---|
${rows.join("\n")}

${naRows.length ? `### Zdůvodněně neaplikovatelné buňky\n\n${naRows.map((f) => `- ${f}`).join("\n")}\n\n` : ""}${extra.length ? `### Další kontroly GUI v e2e (mimo scénáře)\n\n${extra.map((c) => `- \`${c.id}\` ${c.status === "prošlo" ? "✓" : "✗"} – ${c.detail ?? ""}`).join("\n")}\n\n` : ""}${fails.length ? `### Neprošlé buňky\n\n${fails.map((f) => `- ${f}`).join("\n")}\n` : "Všechny buňky prošly.\n"}
## Inventář (vytažený z kódu, \`src/cad/w25a18/inventory.ts\`)

- hlavy textových příkazů 3D (AGENT_COMMANDS): **${cmds.length}** – podle kategorie: ${Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(", ")}
- z toho modelovacích hlav: **${model.length}**, se scénářem matice **${modelCov.length}** (${pct(modelCov.length, model.length)}); bez scénáře (vedené mezery):
${model.filter(([, v]) => !v.scenarios.length).map(([h, v]) => `  - \`${h}\` – ${v.gap ?? "?"}`).join("\n") || "  - žádné"}
- příkazy 2D výkresu: **${inv.draftCommands.length}** (kategorie 2d; pokryty src/cad/draft/*.test.ts)
- ovládací prvky 3D (TIP_MANIFEST) + klávesové zkratky: **${ctrls.length}** – ${Object.entries(ctrlCat).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(", ")}
- prvky karty Tvorba: **${tvorba.length}**, se scénářem GUI e2e **${tvorbaCov.length}** (${pct(tvorbaCov.length, tvorba.length)}); ostatní s důvodem v \`src/cad/w25a18/classes.ts\` (GUI_MODEL):
${tvorba.filter(([, v]) => !v.scenarios?.length).map(([h, v]) => `  - \`${h}\` – ${v.reason ?? v.gap ?? "?"}`).join("\n")}
- tlačítka pásu 2D výkresu: **${inv.draftRibbon.length}** (každé má návod s příkazem, který draft-tips.test.ts spouští)

Přibude-li příkaz nebo tlačítko, \`src/cad/w25a18/a18-inventory.test.ts\` spadne, dokud není zařazen
(\`classes.ts\`) a snímek obnoven (\`A18_WRITE=1\`); modelovací hlava navíc potřebuje scénář nebo vedenou mezeru.
`;
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, md);
console.log(`a18 matice: ${filled}/${total} buněk vyplněno, ${green} zelených; modelovací hlavy ${modelCov.length}/${model.length}; Tvorba GUI ${tvorbaCov.length}/${tvorba.length} → ${out}`);
