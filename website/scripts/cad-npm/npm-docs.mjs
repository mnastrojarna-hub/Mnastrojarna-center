/**
 * Vlna 25 kolo 18 (gui, NPM-01/02/04/05): texty balíku npm `mncad` na jednom místě – README.md (první spustitelný
 * příklad ověřený testem src/cad/w25gui18/npm-readme.test.ts), README.txt, LICENSE.txt (licence programu – oddělená od
 * licencí knihoven v THIRD_PARTY_LICENSES.txt), CHANGELOG.md a metadata package.json (popis cs/en, klíčová slova).
 * Formát verze se NEMĚNÍ: 0.1.0-<8 hex obsahového hashe> (scripts/cad-cli-build.mjs).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const NPM_URL = "https://www.npmjs.com/package/mncad";
export const SITE = "https://www.mnastrojarna.cz";

/** první spustitelný příklad (README.md) – neutrální deska; test ho spouští doslova */
export const FIRST_EXAMPLE = {
  script: [
    'zadání "Plate 120 × 60 × 8, 4 holes Ø8.5 through at 15; 15, 105; 15, 15; 45, 105; 45, material steel"',
    "kvádr 120 60 8",
    "díra 8,5 skrz v 15 15",
    "díra 8,5 skrz v 105 15",
    "díra 8,5 skrz v 15 45",
    "díra 8,5 skrz v 105 45",
    "výkres z modelu",
    "předat",
  ],
  commands: [
    "npx -y mncad version",
    'npx -y mncad start model "Plate" --out mncad-out',
    "npx -y mncad run script.txt --open mncad-out/Plate.mncad --out mncad-out --strict",
  ],
  files: ["mncad-out/Plate.mncad", "mncad-out/Plate.step", "mncad-out/Plate výkres.pdf", "mncad-out/predani.txt"],
  jLine: "J job=Z<date>-<id> verified=1 open=0 missing=0 cmd=ok solid=valid origin=native export=ok link=none rev=r·<rev>",
};

/** popis balíku (npm zobrazuje jen jeden řádek – anglicky a česky v něm) */
export const PKG_DESCRIPTION =
  "MNCAD (Mnástrojárna CAD) CLI and MCP server: parametric 3D/2D CAD from text scripts – parts, assemblies, BOM, engineering drawings, STEP/PDF/DXF. · Parametrický CAD textem: díly, sestavy, kusovník, výkresy, STEP/PDF/DXF.";

export const PKG_KEYWORDS = [
  "mnastrojarna",
  "mn-cad",
  "mncad",
  "cad",
  "parametric-cad",
  "engineering-drawing",
  "assembly",
  "bom",
  "dxf",
  "step",
  "cli",
  "mcp",
  "mcp-server",
  "opencascade",
  "ai-agent",
];

/** licence programu (proprietární freeware) – znění k potvrzení vlastníkem, viz gui-notes */
export function licenseTxt() {
  return [
    "MNCAD CLI (npm package \"mncad\") – licence programu / program license",
    "",
    "Copyright (c) Mnástrojárna s.r.o. (https://www.mnastrojarna.cz). Všechna práva vyhrazena / All rights reserved.",
    "",
    "CS: Program mncad (soubor mncad.mjs a soubory agent-kit/) smíte zdarma používat pro osobní i komerční účely a šířit",
    "v nezměněné podobě. Úpravy, zpětný překlad a prodej programu nejsou dovoleny. Program je poskytován „tak, jak je“,",
    "bez jakékoli záruky; autor neodpovídá za škody vzniklé jeho použitím. Výstupy (modely, výkresy, soubory), které",
    "programem vytvoříte, patří vám.",
    "",
    "EN: You may use the mncad program (mncad.mjs and the agent-kit/ files) free of charge for personal and commercial",
    "purposes and redistribute it unmodified. Modification, reverse engineering and resale are not permitted. The program",
    "is provided \"as is\", without warranty of any kind; the author is not liable for damages arising from its use. The",
    "outputs you create with it (models, drawings, files) are yours.",
    "",
    "Knihovny třetích stran NEJSOU pod touto licencí – každá má svou vlastní / Third-party components are NOT covered by",
    "this license – each keeps its own: see THIRD_PARTY_LICENSES.txt (OpenCascade LGPL-2.1 as the separate, replaceable",
    "file replicad_single.wasm; Roboto fonts Apache-2.0; other bundled npm packages with their license texts).",
    "",
  ].join("\n");
}

/** CHANGELOG.md (zdroj scripts/cad-npm/CHANGELOG.md) */
export function changelogMd() {
  return fs.readFileSync(path.join(HERE, "CHANGELOG.md"), "utf8");
}

/** README.md balíku npm */
export function readmeMd(version) {
  const ex = FIRST_EXAMPLE;
  return [
    `# mncad ${version}`,
    "",
    "MNCAD (Mnástrojárna CAD) without a browser – parametric 3D/2D CAD on OpenCascade, driven by text commands: parts, assemblies, BOM, engineering drawings, STEP / PDF / DXF. CLI, local HTTP API and an MCP server for AI agents.",
    "",
    "CS: MNCAD bez prohlížeče – parametrický 3D/2D CAD ovládaný textovými příkazy: díly, sestavy, kusovník, výkresy, STEP / PDF / DXF. Příkazová řádka, místní HTTP rozhraní a MCP server pro AI agenty.",
    "",
    `Package: ${NPM_URL} · Web app: ${SITE}/cad · Requirements: Node.js 22+`,
    "",
    "## First run (3 commands)",
    "",
    "Create an empty folder with `script.txt`:",
    "",
    "```text",
    ...ex.script,
    "```",
    "",
    "Run:",
    "",
    "```sh",
    ...ex.commands,
    "```",
    "",
    "Expected files:",
    "",
    ...ex.files.map((f) => `- \`${f}\``),
    "",
    "Check the last `J` line of the run (state header; every MNCAD answer ends with it):",
    "",
    "```text",
    ex.jLine,
    "```",
    "",
    "`cmd=ok` all commands ran · `solid=valid` the solid is valid · `export=ok` STEP re-read and checked · `origin=native` built from the MNCAD job journal (replayed) · `verified=1 open=0` the handover is HOTOVO (done). Anything else (`cmd=stop`, `open=1`, `verified=0`) is not done – read the `P` line and `predani.txt`.",
    "",
    "## AI agents (first choice)",
    "",
    `- **Install into an assistant** (Claude Code, Claude Desktop, Codex, Gemini CLI) – step-by-step page with commands, the current version and what has been tested: ${SITE}/en/cad/assistants (CS ${SITE}/cad/asistenti, DE ${SITE}/de/cad/assistenten).`,
    `- **Remote MCP server, nothing to install:** \`${SITE}/mcp\` (Streamable HTTP, no sign-in) for Claude, ChatGPT, Codex and Gemini CLI. It does not compute the model: it checks the script and issues a link, MNCAD computes in the user's browser and the tool \`stav\` returns the result. Running now? ${SITE}/mcp?stav`,
    "- **MCP server:** `npx -y mncad mcp` – tools `start` (job start: binding rules + mandatory guide chapters), `run` (MNCAD text commands), `stav` (job status), `export` (STEP/PDF/DXF/.mncad), `nahlasit` (report). The rules are sent as MCP `instructions` and every tool answer ends with the state header J / P and the `MNCAD-RULES` fingerprint.",
    "- **Minimal MCP config** (Claude Desktop / Claude Code `.mcp.json`, Cursor, Codex and other MCP hosts):",
    "",
    "```json",
    '{ "mcpServers": { "mncad": { "command": "npx", "args": ["-y", "mncad", "mcp"] } } }',
    "```",
    "",
    "- **Agent kit for Claude Code:** `npx -y mncad kit claude` – `.mcp.json`, the `mncad` skill and a `PreToolUse` hook that, during an MNCAD job, denies Python, other CAD tools and hand-written CAD files and queues every denial as a report. Codex: `npx -y mncad kit codex`. The job is ended by a human: `npx -y mncad end`.",
    "- **Job marker:** `mncad start` writes the job marker `.mncad-zakazka.json` into the current folder – the parent of `mncad-out` – and a backup into `mncad-out`. Run every later command from that same folder; the job ends only with `mncad end` (a human). Continue a session with `--resume mncad-out/session.mncad-ws`.",
    "- **After STOP** (`--strict`, exit code 2): no `--formats` files and no link are written and the session is not changed (atomic); `Plate.mncad` keeps the last valid revision. Fix the reported line and run the script again – never switch to another tool.",
    "- **`export=unchecked` is not done:** a STEP above 400 faces is written without the exact file check (ℹ „PŘESNĚ NEOVĚŘENO“) – the `P` line then says `check exact step` (exact check of the re-read file up to 5000 faces), never hand over; advice lines and `agent.advice[].scope` tell the solid (`těleso:`) from the file (`soubor:`).",
    "- **Short start:** `mncad start` prints the job, the binding rules, the list of mandatory chapters and the next step; the full chapter text goes to `mncad-out/zakazka-start.txt` (read it all), `--full` prints everything.",
    "- **Limits and recovery:** `mncad overit` takes `--timeout` / `--max-mem` like `run` and after a limit prints the command to repeat; ✗ `run.timeout` names the last operation, its time, the time since the last progress and the last usable file (session for `--resume`). `stav` after `měřit těleso` shows the exact dimensions of the same revision (`V.src=exact:…`, mesh estimate `V.src=mesh:…`).",
    "- **Memory:** `--max-mem` (default 2048 MB) above the memory of the machine / container (also `--max-mem 0`) is lowered to 85 % of it and the CLI says so – a too large sheet (assembly summary sheet A0) ends with ✗ `run.memory` instead of the process being killed (exit code 137). A run killed from outside is reported by the next `mncad` call as `run.killed` with the last operation and memory. Split the sheet or export sheet by sheet.",
    "- **Export without repeated work:** export reuses the build of the current model (one build, not two) and the exact validity check is cached by geometry fingerprint + kernel version + method (validity line `výsledek z mezipaměti …`); the file check is bound to the file hash (`files[].check.sha256`). Kernel out of memory during a large export says `out of memory` (not a topology defect) – export by subassemblies or parts.",
    "",
    "## Help (separate commands)",
    "",
    "```sh",
    "npx -y mncad help",
    "npx -y mncad help guide",
    "npx -y mncad help commands",
    "npx -y mncad help cheat",
    "npx -y mncad help search hole thread",
    "```",
    "",
    "## Reports (anonymised)",
    "",
    "Errors (✗ / ⚠ / STOP / crash / timeout) are reported automatically without files, geometry or names. The queue lives in `mncad-out/mncad-reports.json`.",
    "",
    "```sh",
    'npx -y mncad report "what did not work" --out mncad-out',
    "npx -y mncad report --status --out mncad-out",
    "npx -y mncad report --flush --out mncad-out",
    "```",
    "",
    "- `--status` prints one line: on/off and why, `sent` (confirmed reports), `queued` (not yet sent) and `fingerprints` (unique defects – a repeated event of the same defect only raises its count, it is not a new report). A second line shows the report states: queued → accepted (the intake confirmed the ID; a retry with the same ID never duplicates) → triaged / resolved (visible to the maintainer only, weekly repair), and events versus distinct defects.",
    "- Follow-up errors that name the same item as an earlier ✗ go into the report of the first cause (`cause=L… follow-ups=…`); 3+ ✗ of one code and feature type are one report (`group count=…`); the first later successful line of the same feature type is linked as the workaround (`retry-ok=L…`). Repeated assumption warnings (`material.density-assumed`, `handover.unsourced`) are one `×N` line and one report per job.",
    "- `--flush` sends the queue now (max. 50); exit 0 when everything was sent, 1 when something stays queued (it is sent next time).",
    "- Off: `--no-report` or `MNCAD_REPORT=0` – only outside a running job; inside a job the report setting is locked at `start`.",
    "",
    "## CLI reference",
    "",
    "```sh",
    "npx -y mncad run script.txt --out mncad-out [--strict] [--formats step,pdf,dxf] [--json] [--share]",
    "npx -y mncad run next.txt --resume mncad-out/session.mncad-ws --out mncad-out",
    "npx -y mncad serve            # local HTTP API (127.0.0.1, token in ~/.config/mncad/token)",
    "npx -y mncad selftest",
    "```",
    "",
    "Exit codes: 0 OK · 1 ✗ · 2 strict STOP · 3 usage/file · 4 crash · 5 timeout · 6 memory · 130 interrupted.",
    "",
    "Inputs: a PDF / DWG / DXF original goes in with `--files DIR` (a missing file = `file.missing` with the list of inputs, another format = `reference.unsupported`). `motion export webm` writes a verified animated PNG (ℹ `motion.video-format`; MP4 / GIF are not made by the CLI, `motion export png` gives a timed PNG sequence).",
    "",
    "## Licenses",
    "",
    "- **Program** (`mncad.mjs`, `agent-kit/`): `LICENSE.txt` – free for personal and commercial use, redistribution unmodified, © Mnástrojárna s.r.o.",
    "- **Third-party components**: `THIRD_PARTY_LICENSES.txt` – each under its own license (OpenCascade LGPL-2.1 as the separate, replaceable `replicad_single.wasm`; Roboto Apache-2.0; bundled npm packages).",
    "",
    `Rules for agents: ${SITE}/cad/rezim-pro-agenty.en.md · Guide: ${SITE}/cad/schema-pro-ai.md · Changes: CHANGELOG.md`,
    "",
  ].join("\n");
}

/** README.txt (vedle souborů ve /cad/cli/<verze>/ i v balíku) */
export function readmeTxt(version) {
  return [
    `mncad ${version} – MN CAD bez prohlížeče / MN CAD without a browser`,
    "",
    "Požadavky: Node.js 22 nebo novější. Requirements: Node.js 22 or newer.",
    "",
    "Spuštění (první cesta) / Run (first choice):",
    "  npx -y mncad run skript.txt --out mncad-out",
    `  Balík npm / npm package: ${NPM_URL}`,
    "  MCP server: npx -y mncad mcp",
    "",
    "Tato verze přesně / this exact version:",
    `  npx -y ${SITE}/cad/cli/${version}/mncad-${version}.tgz run skript.txt --out out`,
    "  nebo stáhněte mncad.mjs, replicad_single.wasm a fonts/ do jedné složky / or download them into one folder:",
    "  node mncad.mjs run skript.txt --out out [--strict] [--share] [--formats step,pdf] [--json]",
    "  node mncad.mjs serve        (místní HTTP API / local HTTP API, token v ~/.config/mncad/token)",
    "  node mncad.mjs help · node mncad.mjs help guide · node mncad.mjs help commands",
    "  node mncad.mjs help cheat · node mncad.mjs help search <slova> · node mncad.mjs selftest",
    "",
    "Jádro jinde / kernel elsewhere: MNCAD_WASM=/cesta/replicad_single.wasm node mncad.mjs run …",
    "  (vedle mncad.mjs smí mít WASM i obsahový hash v názvu / a content-hashed name next to mncad.mjs also works:",
    "  replicad_single.<hash>.wasm)",
    "",
    "Kódy ukončení / exit codes: 0 OK · 1 ✗ · 2 strict STOP · 3 usage/file · 4 crash · 5 timeout · 6 memory · 130 interrupted",
    "Ověření / verify: sha256sum -c SHA256SUMS",
    "Licence programu / program license: LICENSE.txt (zdarma pro osobní i komerční použití / free for personal and commercial use).",
    "Licence knihoven / third-party licenses: THIRD_PARTY_LICENSES.txt (OpenCascade LGPL-2.1 jako samostatný soubor WASM).",
    "Změny / changes: CHANGELOG.md",
    "",
  ].join("\n");
}
