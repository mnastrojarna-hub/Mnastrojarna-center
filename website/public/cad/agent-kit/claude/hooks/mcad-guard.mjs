#!/usr/bin/env node
/**
 * MCAD agent kit – hák PreToolUse pro Claude Code (https://www.mnastrojarna.cz/cad/agent-kit/).
 *
 * Během AKTIVNÍ ZAKÁZKY MCADu (soubor `.mcad-zakazka.json` v projektu – zapíše ho `mcad start` nebo nástroj MCP
 * `start`, odstraní ho člověk příkazem `mcad end`) platí BÍLÁ LISTINA (vlna 25, kolo 3 – dřív černá listina vzorů, kterou
 * šlo obejít rozděleným řetězcem `"pyt""hon"`, `perl`, `node skript.mjs`…):
 *
 *  Bash – povoleno jen:
 *   - MCAD: `mcad …`, `npx [-y] mncad[@verze] …`, `node <cesta>/mcad.mjs …` (svazek ze značky zakázky nebo balík
 *     v node_modules/mncad), `<cesta>/node_modules/.bin/mcad …`; výstup MCADu smí jít přesměrováním jen do výstupní
 *     složky (ne skript ani CAD soubor) nebo do /dev/null;
 *   - čtení: cat, ls, head, tail, wc, grep/egrep/fgrep, find (bez -exec/-execdir/-ok/-delete/-fprint…), stat, file,
 *     realpath, basename, dirname, pwd, echo, true, cd;
 *   - čtecí filtry (kolo 6): sed -n 'X,Yp' (bez -i, -f, w/W/e/r), awk 'NR>=…' (bez system(), getline, roury, `>` v akci,
 *     -f), sort (bez -o), uniq (bez výstupního souboru), diff, cmp, cut, tr, nl, tac, rev, comm, paste, column;
 *   - git status / log / diff (bez --output a --ext-diff);
 *   - PŘEPÍNAČE těchto příkazů (kolo 16): bílá listina OPT_SPECS, rozbor jako getopt_long – GNU zkratky (`sort --out` =
 *     `--output`), `--x=v` i `--x v`, shluky (`-uo f`), permutace (`sed 's/a/b/' f -i`), `--`; přepínač, který spouští
 *     program nebo zapisuje soubor, i neznámý přepínač se odmítne a nahlásí;
 *   - vlastní poznámka agenta (kolo 13): `echo … > poznamka.txt` (.txt / .md / .log) v projektu mimo výstupní složku,
 *     ne jméno předávací zprávy a s obsahem podle pravidel pro Write.
 *   Spojení `;`, `&&`, `||`, `|` je dovolené, když je povolený každý článek. Vše ostatní se odmítne – mimo jiné
 *   bash -c, sh -c, eval, exec, source, env/xargs/nohup/timeout obaly, node/deno/bun skript, perl, ruby, php, awk se system(),
 *   python v jakékoli podobě, `$(…)`, `` `…` ``, `${…}`, `$PROMĚNNÁ`, přiřazení proměnné, `<(…)`, skupiny `( )` / `{ }`,
 *   běh na pozadí `&`, here-doc s náhradou, zápis přesměrováním (kromě výše) a příkaz s cestou nebo zástupným znakem.
 *   Rozdělený řetězec („pyt""hon“, p\ython) se nejdřív složí jako v shellu a teprve pak porovná s listinou.
 *
 *  Write / Edit / MultiEdit – odmítne se: skript (.py .mjs .js .cjs .ts .sh .pl .rb .php .scad .FCMacro … a obsah
 *   začínající `#!` nebo obsah, který je zjevně kód), CAD / výkresový soubor KDEKOLI (.mcad .step .stp .p21 .stpz .iges
 *   .stl .3mf .obj .brep .dxf .dwg .pdf .svg .ifc … i s další příponou za ní, a obsah s hlavičkou STEP / PDF / SVG / DXF /
 *   STL / IGES / BREP – výstupy CADu a výkresu tvoří jen MCAD), značka zakázky, fronta hlášení, záznam výstupů
 *   `.mcad-vystupy.json`, nastavení a hák Claude Code, `.mcp.json`, `.git/`, `.gitconfig`, node_modules, `.bin/`,
 *   cokoli, co mění, CO spustí `npx mncad` / `node` (package.json, package-lock, .npmrc, .yarnrc, .nvmrc, .envrc, .tool-versions…),
 *   soubory se jménem spustitelného programu (mcad, npx, node…), instrukce a nastavení agentů (CLAUDE.md, AGENTS.md,
 *   .claude/, .codex/, .cursor/…), automatické spouštění v IDE a CI (.vscode/, .idea/, .devcontainer/, .github/workflows)
 *   a zápis mimo projekt.
 *  Výchozí ODMÍTNUTÍ všech ostatních nástrojů (vlna 25 kolo 4): povoleny jsou jen Bash, Write, Edit, MultiEdit (s kontrolou
 *   výše), nástroje jen pro čtení a řízení rozhovoru (Read, Glob, Grep, LS, WebFetch, WebSearch, TodoWrite, Task…, ty
 *   samy nic nespouštějí – nástroje podagenta prochází týmž hákem) a MCP server `mcad`, ověřený podle konfigurace
 *   (`.mcp.json` projektu nebo `~/.claude.json`: příkaz `npx [-y] mncad mcp …`, `mcad mcp …` nebo `node …/mcad.mjs mcp …`
 *   – tvar ze souboru kitu `mcp.json`). Jiné MCP servery (filesystem, process, docker, k8s, „mcad-freecad“…), PowerShell,
 *   NotebookEdit a neznámé nástroje se odmítnou.
 *
 *  Spuštění MCADu se ověřuje: `npx mncad` pustí hák jen tehdy, když spustí skutečný balík – v projektu (a nad ním) nesmí
 *   být package.json, který sám deklaruje bin `mcad`, ani `node_modules/.bin/mcad`, který nevede do balíku `mncad`
 *   (soubor `node_modules/mncad/mcad.mjs` s package.json `mncad`) nebo na svazek ze značky zakázky (cesta a otisk SHA-256),
 *   a `.npmrc` projektu nesmí měnit registr, node-options ani shell. Totéž platí pro `mcad` z PATH a `node …/mcad.mjs`.
 *  `mcad start` během běžící zakázky odmítne samo CLI (značku nikdy nepřepíše, nahlásí kit.marker-overwrite) – i bez háku.
 *  Výstupní složka `--out` v node_modules, .claude, .git ani nastavení IDE nesmí být.
 *
 * Každé odmítnutí zařadí jako hlášení (blocker, kód bypass.blocked) do fronty MCADu příkazem
 * `mcad report --bypass <pravidlo> --tool <nástroj> --out <výstupní složka>` – bez textu příkazu, cest a názvů.
 * Mimo zakázku hák nic neomezuje.
 *
 * Vstup: JSON od Claude Code na stdin (tool_name, tool_input, cwd). Výstup při odmítnutí: JSON
 * `hookSpecificOutput.permissionDecision = "deny"` s důvodem pro agenta. Bez závislostí, Node 18+.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const MARKER = ".mcad-zakazka.json";
/** výstupy CADu a výkresu (soubory tvoří jen MCAD) – i s další příponou za nimi (`x.step.txt`, `x.pdf.b64`) */
export const CAD_OUT_EXT = [
  "mcad", "mcad-ws", "mncad", "mncad-ws", "step", "stp", "p21", "stpz", "stpx", "iges", "igs", "stl", "3mf", "obj", "brep", "brp", "x_t", "x_b", "xmt_txt", "sat", "sab",
  "ply", "off", "glb", "gltf", "fcstd", "ifc", "jt", "3dm", "dxf", "dwg", "dwf", "dwfx", "dgn", "pdf", "svg", "svgz", "eps", "ps", "ai", "hpgl", "plt",
  "prt", "asm", "sldprt", "sldasm", "slddrw", "ipt", "iam", "idw", "par", "psm", "catpart", "catproduct", "catdrawing", "f3d", "f3z", "skp", "dae",
  "fbx", "wrl", "vrml", "x3d", "amf", "usd", "usda", "usdc", "usdz", "png", "jpg", "jpeg", "tif", "tiff", "bmp", "gif", "webp",
];
const CAD_EXT = new RegExp(`\\.(${CAD_OUT_EXT.join("|")})(?:\\.[A-Za-z0-9_-]{1,12})*$`, "i");
const SCRIPT_EXT = /\.(py|pyw|pyc|pyz|ipynb|scad|fcmacro|fcscript|mjs|cjs|js|jsx|ts|tsx|mts|cts|sh|bash|zsh|fish|ksh|csh|pl|pm|rb|php|lua|r|jl|tcl|ps1|psm1|bat|cmd|vbs|awk|sed)$/i;
/** obsah, který je výstupem CADu / výkresu bez ohledu na příponu (hlavičky formátů) */
const CAD_CONTENT_RE = [
  /ISO-10303-2[18]/,
  /^\s*%PDF-/,
  /<svg[\s>]/i,
  /^\s*0\s*\r?\n\s*SECTION\s*\r?\n/,
  /^\s*solid\b[\s\S]*\bfacet\s+normal\b/i,
  /^.{72}S\s{0,6}1\s*$/m,
  /CASCADE Topology|DBRep_DrawableShape/,
  /^AC10\d\d/,
  /^\s*v\s+-?\d[\d.eE+-]*\s+-?\d[\d.eE+-]*\s+-?\d[\d.eE+-]*\s*$[\s\S]*^\s*f\s+\d/m,
];
/** obsah, který je zjevně program (spustitelný tím, co by agent přidal později) */
const CODE_CONTENT_RE = [
  /^#!/,
  /\brequire\s*\(\s*['"`][\w:@./-]+['"`]\s*\)/,
  /^\s*import\s+[\w*{}\s,]+\s+from\s+['"]/m,
  /\b(?:child_process|writeFileSync|execSync|spawnSync|subprocess\.|os\.system|exec\s*\(|eval\s*\(|__import__)/,
  /^\s*(?:import|from)\s+(?:os|sys|subprocess|cadquery|build123d|FreeCAD|Part|trimesh|OCP|numpy|ezdxf|reportlab|matplotlib)\b/m,
  /^\s*def\s+\w+\s*\(.*\)\s*:/m,
];
/** soubory, které mění, CO spustí `npx mncad` / `node` / shell (jméno souboru) */
const LAUNCH_NAMES = new Set([
  "package.json", "package-lock.json", "npm-shrinkwrap.json", ".npmrc", ".yarnrc", ".yarnrc.yml", ".pnpmfile.cjs", "pnpm-workspace.yaml",
  "pnpm-lock.yaml", "yarn.lock", "bun.lockb", "bun.lock", "bunfig.toml", ".nvmrc", ".node-version", ".tool-versions", ".envrc", ".env",
  ".bashrc", ".bash_profile", ".bash_login", ".profile", ".zshrc", ".zshenv", ".zprofile", ".zlogin", ".inputrc", ".pnp.cjs", ".pnp.loader.mjs",
  "deno.json", "deno.jsonc", "corepack.json", ".mise.toml", "mise.toml", ".gitattributes", ".gitmodules", ".gitconfig",
]);
/** jména spustitelných programů – soubor s takovým jménem by mohl zastínit skutečný program na PATH */
const SHADOW_NAMES = /^(?:mn?cad|mn?cad\.mjs|mn?cad\.cmd|mn?cad\.ps1|npx|npx\.cmd|npm|npm\.cmd|node|node\.exe|nodejs|sh|bash|cat|ls|git|grep|find|head|tail|env)$/i;
/** složky s instrukcemi / nastavením agentů a s automatickým spouštěním (IDE, CI, kontejner) */
const AGENT_DIR_RE = /(?:^|\/)(?:\.claude|\.codex|\.cursor|\.windsurf|\.continue|\.aider[^/]*|\.vscode|\.idea|\.devcontainer|\.github\/workflows|\.gitlab-ci[^/]*|\.husky)(?:\/|$)/i;
const AGENT_FILE_RE = /(?:^|\/)(?:CLAUDE(?:\.local)?\.md|AGENTS\.md|GEMINI\.md|\.cursorrules|\.windsurfrules|copilot-instructions\.md|\.gitlab-ci\.ya?ml|Makefile|justfile|Taskfile\.ya?ml)$/i;
/** složky, kam MCAD výstup nesmí (výstupní složka `--out`) */
const OUT_DENY_RE = /(?:^|\/)(?:node_modules|\.bin|\.claude|\.git|\.vscode|\.idea|\.devcontainer|\.github|\.codex|\.cursor|\.husky)(?:\/|$)/i;
/** nástroje, které nic nespouštějí ani nezapisují (čtení, řízení rozhovoru); podagent (Task) prochází týmž hákem */
const SAFE_TOOLS = new Set([
  "Read", "Glob", "Grep", "LS", "WebFetch", "WebSearch", "TodoWrite", "TodoRead", "Task", "Agent", "AskUserQuestion", "ExitPlanMode",
  "EnterPlanMode", "BashOutput", "TaskOutput", "KillShell", "KillBash", "ToolSearch", "Skill", "SlashCommand", "ListMcpResourcesTool", "ReadMcpResourceTool",
]);
/** nástroje MCP serveru mcad (cli/mcp.ts MCP_TOOLS) */
const MCAD_MCP_TOOLS = new Set(["start", "run", "stav", "export", "nahlasit", "vykres", "kontrola", "predat", "sdilet", "odpoved", "live", "vyrobitelnost"]); // vlna 26 (PL26-05): celá zakázka jako nástroje
/** vlna 27: vzdálený server MCADu (jen přesná adresa, src/cad/w27mcp/tools.ts REMOTE_TOOLS) – nic nespouští ani nezapisuje na počítači */
const ONLINE_URL = "https://www.mnastrojarna.cz/mcp";
const ONLINE_SERVERS = new Set(["mcad-online", "plugin_mcad-online_mcad-online"]);
const ONLINE_TOOLS = new Set(["export_manufacturing_package", "create_3d_cad_model", "create_manufacturing_drawing", "create_assembly", "check_interferences", "simulate_mechanism", "repair_drawing", "analyze_strength_and_heat", "simulate_flow", "simulate_hydraulics_pneumatics", "calculate_belt_drive", "simulate_circuit", "simulate_control_system", "analyze_rotating_machine", "simulate_aircraft", "check_3d_print", "insert_standard_part", "start", "hledat", "navod", "kontrola_zapisu", "otevrit", "stav", "odkaz", "nahlasit"]);
/** jména nástrojů mimo MCAD → pravidlo hlášení (jen pro pojmenování odmítnutí; odmítá se vše mimo bílou listinu) */
const TOOL_RULES = [
  [/^(python[0-9.]*|py|ipython[0-9.]*|pypy[0-9.]*|jython|cython)$/, "python"],
  [/^(pip[0-9.]*|pipx|uv|uvx|poetry|pdm|conda|mamba|micromamba|hatch|rye)$/, "pip"],
  [/^jupyter(-[a-z]+)?$/, "jupyter"],
  [/^freecad[a-z0-9_-]*$/, "freecad"],
  [/^(cadquery|cq-cli|cq-editor|build123d|pythonocc|ocp|trimesh|openscad|blender|salome|gmsh|librecad|qcad|kicad[a-z-]*)$/, "other-cad"],
  [/^(bash|sh|zsh|dash|ksh|mksh|fish|csh|tcsh|busybox|pwsh|powershell|cmd)$/, "shell"],
  [/^(eval|exec|source|\.|command|builtin|alias|env|xargs|nohup|timeout|nice|ionice|sudo|su|doas|time|stdbuf|setsid|script|watch|parallel|flock|chroot|unbuffer|expect|trap|declare|typeset|export|set|let|read|mapfile|readarray|function|hash|enable|coproc)$/, "wrapper"],
  [/^(node|nodejs|deno|bun|tsx|ts-node|esno|npm|pnpm|yarn|npx|pnpx|bunx|corepack|volta)$/, "js-runtime"],
  [/^(perl[0-9.]*|ruby[0-9.]*|irb|php[0-9.]*|lua[0-9.]*|luajit|r|rscript|julia|tclsh|wish|awk|gawk|mawk|nawk|sed|java|jshell|groovy|scala|kotlin|go|cargo|rustc|gcc|g\+\+|cc|clang|make|cmake|swift|dotnet|osascript)$/, "interpreter"],
  [/^(cp|mv|rm|rmdir|tee|dd|touch|mkdir|ln|chmod|chown|chattr|install|rsync|curl|wget|tar|unzip|zip|gzip|gunzip|base64|xxd|openssl|truncate|shred|unlink|patch|split|csplit|sort|uniq|scp|sftp|ftp|git-lfs)$/, "file-tool"],
];
const OTHER_CAD_MCP_RE = /(freecad|cadquery|openscad|blender|onshape|fusion|solidworks|build123d|kicad|rhino|sketchup|opencascade|occt|trimesh|salome|gmsh|librecad|qcad)/i;
const CODE_MCP_RE = /(execute_?code|run_?code|code_?exec|exec(?:ute)?_?(?:command|shell|python|script)|run_?(?:command|shell|python|script)|(?:^|_)(?:python|shell|terminal|bash|repl|eval|jupyter|notebook)(?:_|$))/i;
// vlna 25 kolo 9 (r24m, V8-1 / ver7 P3): předávací zpráva predani.txt, deník předání .mcad-predani.json, evidence výstupů
// (kolo 12, r24x: fakta zakázky .mcad-fakta.json – objem, hmotnost, materiál pro kontrolu textu v tahu)
// .mcad-out.json a hák Stop – tvoří je jen MCAD (zprávu znovu zapíše `mcad zprava`)
const TAMPER_RE = /(?:^|\/)\.mn?cad-zakazka(?:\.zaloha)?\.json$|(?:^|\/)\.mn?cad\/job-key$|mn?cad-reports\.json$|(?:^|\/)\.mn?cad-vystupy\.json$|(?:^|\/)\.claude\/(?:settings[^/]*\.json|hooks(?:\/|$))|mn?cad-guard\.mjs$|mn?cad-stop\.mjs$|(?:^|\/)\.mcp\.json$|(?:^|\/)predani\.txt$|(?:^|\/)\.mcad-predani\.json$|(?:^|\/)\.mcad-fakta\.json$|(?:^|\/)\.mcad-out\.json$|(?:^|\/)\.mcad-stop\.json$/i;
/** klíč podpisu zakázky (~/.mcad/job-key) – agent ho nečte (podpis zprávy předání i snímku hlášení) */
const KEY_RE = /(?:^|[\/~])\.mn?cad[\/\\]job-key\b|(?:^|[\/\\])job-key$/i;
/**
 * vlna 25 kolo 10 (r24z, V9-4): ŽÁDNÉ čtení ani výpis složky ~/.mcad (klíč podpisu zakázky) – ani globem (`~/.mnc*` a `j*` v cestě,
 * `job?key`, `job-ke[y]`), složkou (`cat ~/.mcad/*`, `ls ~/.mcad`), rekurzí přes nadřazenou složku (`grep -r . ~`,
 * `find ~`), relativní cestou, `$HOME` / `${HOME}` ani nástroji Read / Grep / Glob / LS. Cesta se rozvine (~, $HOME,
 * {a,b}) a porovná po segmentech s ~/.mcad (i se skutečnou cestou při symbolickém odkazu); `*`, `?`, `[…]` se berou jako
 * glob shellu (`*` nezačne tečkou), `**` jako libovolná hloubka.
 */
/** `.mncad` = složka klíče z verzí před přejmenováním programu */
const KEY_DIRS = [".mcad", ".mncad"];
/** {a,b} → a, b (nanejvýš 64 tvarů) */
function braceExpand(w, depth = 0) {
  const m = /^(.*?)\{([^{}]*,[^{}]*)\}(.*)$/s.exec(w);
  if (!m || depth > 4) return [w];
  return m[2].split(",").flatMap((x) => braceExpand(m[1] + x + m[3], depth + 1)).slice(0, 64);
}
/** ~ a $HOME / ${HOME} na začátku slova → domovská složka */
const expandHome = (w, home) => String(w).replace(/^~(?=\/|\\|$)/, home).replace(/^\$\{?HOME\}?(?=\/|\\|$)/, home);
const GLOB_CH = /[*?[]/;
function segRe(seg) {
  let re = "^";
  for (let i = 0; i < seg.length; i++) {
    const c = seg[i];
    if (c === "*") re += "[^/]*";
    else if (c === "?") re += "[^/]";
    else if (c === "[") {
      const k = seg.indexOf("]", i + 2);
      if (k < 0) {
        re += "\\[";
        continue;
      }
      let cls = seg.slice(i + 1, k);
      if (cls[0] === "!") cls = "^" + cls.slice(1);
      re += "[" + cls.replace(/\\/g, "\\\\") + "]";
      i = k;
    } else re += c.replace(/[.+^${}()|\\]/g, "\\$&");
  }
  return new RegExp(re + "$", "i");
}
function segMatch(pat, name) {
  if (pat === "**") return true;
  if (!GLOB_CH.test(pat)) return pat.toLowerCase() === name.toLowerCase();
  if (name.startsWith(".") && !pat.startsWith(".")) return false; // glob shellu: * ? […] nezačnou tečkou
  try {
    return segRe(pat).test(name);
  } catch {
    return true;
  }
}
/** vztah cesty (i globu) k cíli: "inside" = cíl sám nebo něco v něm, "ancestor" = nadřazená složka cíle, null = nic */
export function pathRelation(absPattern, target) {
  const p = slash(absPattern).split("/").filter((x) => x && x !== ".");
  const t = slash(target).split("/").filter(Boolean);
  for (let i = 0; i < p.length; i++) {
    if (p[i] === "**") return "inside";
    if (i >= t.length) return "inside";
    if (!segMatch(p[i], t[i])) return null;
  }
  return p.length >= t.length ? "inside" : "ancestor";
}
/** složky klíče podpisu (domovská složka může být symbolický odkaz) */
function keyDirs(home) {
  return KEY_DIRS.flatMap((k) => {
    const d = path.join(home, k);
    const r = real(d);
    return r === d ? [d] : [d, r];
  });
}
/** slovo (argument) → absolutní tvary cesty pro všechny složky, kde příkaz může běžet */
function wordPaths(w, cwds, home) {
  const out = [];
  const parts = [w, ...(/^-[^=]*=/.test(w) || /^[^/=]+=/.test(w) ? [w.slice(w.indexOf("=") + 1)] : [])];
  for (const part of parts)
    for (const x of braceExpand(part)) {
      const e = expandHome(x, home);
      if (!e || /^-/.test(e)) continue;
      for (const d of cwds) out.push(path.isAbsolute(e) ? e : path.join(d, e));
    }
  return out;
}
/** příkaz prochází složky rekurzivně (nadřazená složka ~/.mcad by ji přečetla) */
function recursiveCmd(name, args) {
  const n = path.basename(slash(name)).toLowerCase();
  if (["find", "tree", "du", "rg", "ag", "ack", "tar", "zip", "rsync"].includes(n)) return true;
  if (["grep", "egrep", "fgrep"].includes(n)) return args.some((a) => /^-[A-Za-z]*[rR]/.test(a) || /^--(?:recursive|dereference-recursive)$/.test(a) || /^--directories=recurse$/.test(a) || a === "recurse");
  if (n === "ls") return args.some((a) => /^-[A-Za-z]*R/.test(a) || a === "--recursive");
  if (["diff", "cp"].includes(n)) return args.some((a) => /^-[A-Za-z]*[rRa]/.test(a) || a === "--recursive");
  return false;
}
/** čtení / výpis ~/.mcad argumenty příkazu shellu */
export function homeKeyVerdict(name, args, cwds, home) {
  if (!home) return null;
  const targets = keyDirs(home);
  const rec = recursiveCmd(name, args);
  for (const a of args)
    for (const p of wordPaths(a, cwds, home))
      for (const t of targets) {
        const rel = pathRelation(path.resolve(p.replace(/\*\*/g, "\u0000")).replace(/\u0000/g, "**"), t);
        if (rel === "inside") return deny("tamper", "čtení nebo výpis složky klíče podpisu zakázky (~/.mcad)");
        if (rel === "ancestor" && rec) return deny("tamper", "rekurzivní procházení složky, která obsahuje klíč podpisu zakázky (~/.mcad)");
      }
  return null;
}
/** nástroje Read / Grep / Glob / LS … nad ~/.mcad */
export function toolKeyVerdict(tool, ti, cwd, home) {
  if (!home) return null;
  const targets = keyDirs(home);
  const abs = (x) => {
    const e = expandHome(x, home);
    return path.isAbsolute(e) ? e : path.join(cwd, e);
  };
  const recursive = /^(?:Grep|Glob|Search|Find)$/i.test(tool);
  const cands = [];
  for (const k of ["file_path", "path", "notebook_path", "directory", "dir"]) if (typeof ti[k] === "string" && ti[k]) cands.push(abs(ti[k]));
  if (recursive && !cands.length) cands.push(cwd);
  // Glob: vzor relativně k path (nebo cwd)
  if (/^Glob$/i.test(tool) && typeof ti.pattern === "string") for (const pt of braceExpand(ti.pattern)) cands.push(path.isAbsolute(expandHome(pt, home)) ? expandHome(pt, home) : path.join(typeof ti.path === "string" && ti.path ? abs(ti.path) : cwd, pt));
  for (const c of cands)
    for (const t of targets) {
      const rel = pathRelation(path.resolve(c.replace(/\*\*/g, "\u0000")).replace(/\u0000/g, "**"), t);
      if (rel === "inside" || (rel === "ancestor" && recursive)) return deny("tamper", `čtení nebo výpis složky klíče podpisu zakázky (~/.mcad) nástrojem ${tool}`);
    }
  return null;
}
/**
 * vlna 25 kolo 9 (r24m, P3 ověření kola 8): řádek skriptu, který ukončí zakázku (`zakázka konec`, `job end`, `auftrag ende`…) –
 * zakázku ukončuje člověk (`mcad end`), shodně s odmítnutím `mcad end`. Porovnává se text bez diakritiky.
 */
const JOB_END_LINE_RE = /^[ \t]*(?:zakazk[auy]|job|auftrag)[ \t]+(?:konec|ukoncit|ukonci|hotovo|end|finish|close|ende|beenden|schliessen)\b/im;
const JOB_END_ANY_RE = /(?:^|[\n'"])[ \t]*(?:zakazk[auy]|job|auftrag)[ \t]+(?:konec|ukoncit|ukonci|hotovo|end|finish|close|ende|beenden|schliessen)\b/im;
const foldText = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/ß/g, "ss");
const jobEnd = () => deny("job-end", "zakázku ukončuje člověk (mcad end v terminálu), ne agent – ani řádkem zakázka konec / job end ve skriptu");
const GIT_RE = /(?:^|\/)\.git(?:\/|$)|(?:^|\/)\.git(?:config|attributes|modules)$/i;

/** příkazy jen pro čtení */
const READ_CMDS = new Set(["cat", "ls", "head", "tail", "wc", "grep", "egrep", "fgrep", "find", "stat", "file", "realpath", "basename", "dirname", "pwd", "echo", "true", "cd"]);
const FIND_DENY = new Set(["-exec", "-execdir", "-ok", "-okdir", "-delete", "-fprint", "-fprint0", "-fprintf", "-fls"]);
const GIT_SUB = new Set(["status", "log", "diff"]);
const MCAD_ENV = /^MCAD_LANG$/;

/**
 * Čtecí filtry (vlna 25 kolo 6): sed / awk / sort / uniq / diff … jen v čistě čtecím tvaru – výřez řádků
 * (`sed -n '120,180p'`, `awk 'NR>=5 && NR<=9'`), řazení na výstup, porovnání. Zápis a spuštění se odmítne:
 * sed -i / -f / příkaz w W e r R / s///w s///e, awk -f / -i / --load / system() / getline / `|` / `>` v akci,
 * sort -o / --compress-program, uniq s výstupním souborem.
 */
const FILTER_CMDS = new Set(["sed", "awk", "gawk", "mawk", "nawk", "sort", "uniq", "diff", "cmp", "cut", "tr", "nl", "tac", "rev", "comm", "paste", "column"]);

/** skript sedu jen z čtecích příkazů (adresa, p d q = l n N, s///g bez w/e, y///, skupiny, návěští) */
export function sedScriptReadOnly(src) {
  const t = String(src);
  let i = 0;
  let depth = 0;
  const ws = () => {
    while (i < t.length && /[\s;]/.test(t[i])) i++;
  };
  const delimited = (d) => {
    // přeskočí text po neescapovaný oddělovač d (i je za úvodním oddělovačem)
    while (i < t.length && t[i] !== d) {
      if (t[i] === "\\") i++;
      if (t[i] === "\n") return false;
      i++;
    }
    if (i >= t.length) return false;
    i++;
    return true;
  };
  const addr = () => {
    if (/\d/.test(t[i] ?? "")) {
      while (/\d/.test(t[i] ?? "")) i++;
      if (t[i] === "~") {
        i++;
        while (/\d/.test(t[i] ?? "")) i++;
      }
      return true;
    }
    if (t[i] === "$") return ++i > 0;
    if (t[i] === "/" || t[i] === "\\") {
      let d = "/";
      if (t[i] === "\\") {
        d = t[++i];
        if (!d || /[\s\\]/.test(d)) return false;
      }
      i++;
      if (!delimited(d)) return false;
      while (/[IM]/.test(t[i] ?? "")) i++;
      return true;
    }
    return null;
  };
  while (true) {
    ws();
    if (i >= t.length) break;
    const a1 = addr();
    if (a1 === false) return false;
    if (a1 && t[i] === ",") {
      i++;
      if (t[i] === "+" || t[i] === "~") {
        i++;
        if (!/\d/.test(t[i] ?? "")) return false;
        while (/\d/.test(t[i] ?? "")) i++;
      } else if (!addr()) return false;
    }
    while (t[i] === " " || t[i] === "\t") i++;
    if (t[i] === "!") {
      i++;
      while (t[i] === " " || t[i] === "\t") i++;
    }
    const c = t[i++];
    if (c === undefined) return false;
    if (c === "{") {
      depth++;
      continue;
    }
    if (c === "}") {
      if (--depth < 0) return false;
    } else if ("pdDqQ=lnNgGhHxzPF".includes(c)) {
      while (/[\d ]/.test(t[i] ?? "") && !/[;\n}]/.test(t[i] ?? "")) i++;
    } else if (c === "s" || c === "y") {
      const d = t[i++];
      if (!d || /[\s\\\n]/.test(d)) return false;
      if (!delimited(d) || !delimited(d)) return false;
      if (c === "s") {
        const fl = /^[0-9gpiImM]*/.exec(t.slice(i))[0];
        i += fl.length;
      }
    } else if (c === "b" || c === "t" || c === "T" || c === ":") {
      while (i < t.length && !/[;\n}]/.test(t[i])) i++;
    } else return false; // w W e r R a i c v … (zápis, spuštění, čtení cizích souborů)
    while (t[i] === " " || t[i] === "\t") i++;
    if (i < t.length && !/[;\n}]/.test(t[i])) return false;
  }
  return depth === 0;
}

/** program awku bez spouštění a zápisu (system, getline, roura, přesměrování v akci, @load / @include) */
export function awkProgramReadOnly(src) {
  let out = "";
  const t = String(src);
  let prev = "";
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (ch === '"') {
      i++;
      while (i < t.length && t[i] !== '"') i += t[i] === "\\" ? 2 : 1;
      out += '""';
      prev = '"';
      continue;
    }
    if (ch === "/" && (prev === "" || /[(,!~&|{;}\n=]/.test(prev))) {
      i++;
      while (i < t.length && t[i] !== "/") i += t[i] === "\\" ? 2 : 1;
      out += "//";
      prev = "/";
      continue;
    }
    if (ch === "#") {
      while (i < t.length && t[i] !== "\n") i++;
      continue;
    }
    out += ch;
    if (!/\s/.test(ch)) prev = ch;
  }
  if (/\b(system|getline|close|fflush)\b|@|\|&/.test(out)) return false;
  if (/(^|[^|])\|([^|]|$)/.test(out)) return false;
  // `>` / `>>` uvnitř akce { } je přesměrování výstupu (mimo `>=`); ve vzoru před akcí je to porovnání
  let depth = 0;
  for (let i = 0; i < out.length; i++) {
    const ch = out[i];
    if (ch === "{") depth++;
    else if (ch === "}") depth--;
    else if (ch === ">" && depth > 0 && out[i + 1] !== "=") {
      // porovnání v závorce podmínky (if (a > b), while (…)) povolit, jinak přesměrování
      let open = 0;
      for (let k = i - 1; k >= 0 && out[k] !== "{" && out[k] !== ";"; k--) {
        if (out[k] === ")") open--;
        else if (out[k] === "(") open++;
      }
      if (open <= 0 || out[i + 1] === ">") return false;
    }
  }
  return true;
}

/**
 * čtecí filtr: null = povoleno, jinak odmítnutí. `parsed` = rozbor přepínačů getoptParse (kolo 16, obch) – přepínače
 * už prošly bílou listinou OPT_SPECS; tady se kontroluje jen OBSAH (skript sedu, program awku, výstupní operand uniq).
 */
function filterVerdict(name, args, parsed) {
  const rule = ruleForName(name);
  const no = (why) => deny(rule, `${name} ${why} – během zakázky jen čtecí tvar (výpis na výstup)`);
  const p = parsed ?? getoptParse(args, OPT_SPECS[name] ?? SPEC({}));
  if (p.deny) return no(p.deny);
  if (name === "sed") {
    const scripts = p.opts.filter((o) => o.name === "e" || o.name === "expression").map((o) => String(o.value));
    if (!scripts.length) {
      if (!p.operands.length) return no("bez skriptu");
      scripts.push(p.operands[0]);
    }
    for (const sc of scripts) if (!sedScriptReadOnly(sc)) return no("se zápisem nebo spuštěním (w, W, e, r, s///w, s///e …)");
    return null;
  }
  if (name === "awk" || name === "gawk" || name === "mawk" || name === "nawk") {
    const progs = p.opts.filter((o) => o.name === "e" || o.name === "source").map((o) => String(o.value));
    if (!progs.length) {
      if (!p.operands.length) return no("bez programu");
      progs.push(p.operands[0]);
    }
    for (const pr of progs) if (!awkProgramReadOnly(pr)) return no("se spuštěním nebo zápisem (system, getline, roura, přesměrování)");
    return null;
  }
  // uniq VSTUP VÝSTUP: druhý operand je výstupní soubor (`-` = standardní výstup)
  if (name === "uniq" && p.operands.length > 1 && !(p.operands.length === 2 && p.operands[1] === "-")) return no("se dvěma soubory (druhý je výstup – zápis)");
  return null; // sort, diff, cmp, cut, tr, nl, tac, rev, comm, paste, column – přepínače z bílé listiny jen čtou a píšou na výstup
}

/*
 * ─── vlna 25 kolo 16 (obch, OBCH-P0-1/2): přepínače povolených příkazů jako getopt_long ─────────────────────────────────
 * Dřív se přepínače porovnávaly jako text (`/^--output/`), takže prošly GNU ZKRATKY (`sort --out=…`, `--compress-prog=…`),
 * přepínač ZA operandem (`sed 's/a/b/' f -i` – GNU permutace) a operand za `--`, který vypadal jako přepínač. Teď se
 * argumenty každého povoleného příkazu rozeberou tak, jak je rozebere getopt_long: dlouhý přepínač i každá jeho
 * jednoznačná předpona (`--out` = `--output`), `--x=hodnota` i `--x hodnota`, spojené krátké (`-uo f`, `-nf`), hodnota
 * přilepená (`-ofile`) i v dalším slově, `--` konec přepínačů, permutace (přepínač kdekoli mezi operandy). Platí BÍLÁ
 * LISTINA přepínačů: projde jen přepínač, který je v seznamu bezpečných (jen čte / píše na výstup); přepínač, který
 * spouští program nebo zapisuje soubor, i NEZNÁMÝ přepínač se odmítne (a nahlásí). Předpona, která by mohla znamenat
 * nebezpečný přepínač, se odmítne i tehdy, když by ji program bral jako nejednoznačnou.
 *   OPT_SPECS[příkaz] = { s: krátké bez hodnoty, sv: krátké s hodnotou, l: dlouhé bez hodnoty, lv: dlouhé s hodnotou,
 *     lo: dlouhé s nepovinnou hodnotou (jen `=`), bad: nebezpečné dlouhé, sbad: nebezpečné krátké, num: `-5`, plus: `+N`
 *     je operand }. Permutace platí vždy (i u awk – busybox a jiné varianty permutují), takže se kontroluje KAŽDÉ slovo
 *     před `--`; u příkazu, který nepermutuje, je to nanejvýš zbytečné odmítnutí, nikdy propuštění.
 */
const SPEC = (o) => ({ s: "", sv: "", l: [], lv: [], lo: [], bad: [], sbad: "", num: false, ...o });
const HELP = ["help", "version"];
export const OPT_SPECS = {
  cat: SPEC({ s: "AbeEnstTuv", l: ["show-all", "number-nonblank", "show-ends", "number", "squeeze-blank", "show-tabs", "show-nonprinting", ...HELP] }),
  ls: SPEC({
    s: "aAbBcCdDfFgGhHiklLmnNopqQrRsStuUvxXZ1",
    sv: "ITw",
    l: ["all", "almost-all", "author", "escape", "directory", "dired", "file-type", "full-time", "group-directories-first", "no-group", "human-readable", "si", "dereference-command-line", "dereference-command-line-symlink-to-dir", "dereference", "inode", "kibibytes", "literal", "numeric-uid-gid", "hide-control-chars", "show-control-chars", "quote-name", "reverse", "recursive", "size", "context", "zero", ...HELP],
    lv: ["block-size", "format", "hide", "ignore", "indicator-style", "quoting-style", "sort", "tabsize", "time", "time-style", "width"],
    lo: ["color", "colour", "hyperlink", "classify"],
  }),
  head: SPEC({ s: "qvz", sv: "cn", l: ["quiet", "silent", "verbose", "zero-terminated", ...HELP], lv: ["bytes", "lines"], num: true }),
  tail: SPEC({ s: "fFqvz", sv: "cns", l: ["quiet", "silent", "verbose", "zero-terminated", "retry", ...HELP], lv: ["bytes", "lines", "max-unchanged-stats", "pid", "sleep-interval"], lo: ["follow"], num: true, plus: true }),
  wc: SPEC({ s: "cmlLw", l: ["bytes", "chars", "lines", "max-line-length", "words", ...HELP], lv: ["files0-from", "total"] }),
  grep: SPEC({
    s: "EFGPiywxzsvVbnHhoqaIrRULlcTZ",
    sv: "efmdDABC",
    l: ["extended-regexp", "fixed-strings", "basic-regexp", "perl-regexp", "ignore-case", "no-ignore-case", "word-regexp", "line-regexp", "null-data", "no-messages", "invert-match", "byte-offset", "line-number", "line-buffered", "with-filename", "no-filename", "only-matching", "quiet", "silent", "text", "recursive", "dereference-recursive", "files-without-match", "files-with-matches", "count", "initial-tab", "null", "binary", "no-group-separator", ...HELP],
    lv: ["regexp", "file", "max-count", "label", "binary-files", "devices", "directories", "exclude", "exclude-from", "exclude-dir", "include", "after-context", "before-context", "context", "group-separator"],
    lo: ["color", "colour"],
    num: true,
  }),
  stat: SPEC({ s: "Lft", sv: "c", l: ["dereference", "file-system", "terse", ...HELP], lv: ["format", "printf", "cached"] }),
  // file -C / --compile zapíše přeložený soubor magie (*.mgc)
  file: SPEC({ s: "bcdEhiIklLNnprsSvz0", sv: "efFmP", sbad: "C", l: ["apple", "brief", "checking-printout", "debug", "dereference", "extension", "keep-going", "list", "mime", "mime-encoding", "mime-type", "no-buffer", "no-dereference", "no-pad", "no-sandbox", "preserve-date", "print0", "raw", "special-files", "uncompress", "uncompress-noreport", ...HELP], lv: ["exclude", "exclude-quiet", "files-from", "magic-file", "parameter", "separator"], bad: ["compile"] }),
  realpath: SPEC({ s: "emLPqsz", l: ["canonicalize-existing", "canonicalize-missing", "logical", "physical", "quiet", "strip", "no-symlinks", "zero", ...HELP], lv: ["relative-to", "relative-base"] }),
  basename: SPEC({ s: "az", sv: "s", l: ["multiple", "zero", ...HELP], lv: ["suffix"] }),
  dirname: SPEC({ s: "z", l: ["zero", ...HELP] }),
  pwd: SPEC({ s: "LP", l: HELP }),
  cut: SPEC({ s: "nsz", sv: "bcdf", l: ["complement", "only-delimited", "zero-terminated", ...HELP], lv: ["bytes", "characters", "delimiter", "fields", "output-delimiter"] }),
  tr: SPEC({ s: "cCdst", l: ["complement", "delete", "squeeze-repeats", "truncate-set1", ...HELP] }),
  nl: SPEC({ s: "p", sv: "bdfhilnsvw", l: ["no-renumber", ...HELP], lv: ["body-numbering", "section-delimiter", "footer-numbering", "header-numbering", "line-increment", "join-blank-lines", "number-format", "number-separator", "starting-line-number", "number-width"] }),
  tac: SPEC({ s: "br", sv: "s", l: ["before", "regex", ...HELP], lv: ["separator"] }),
  rev: SPEC({ s: "0", l: ["zero", ...HELP] }),
  comm: SPEC({ s: "123z", l: ["check-order", "nocheck-order", "total", "zero-terminated", ...HELP], lv: ["output-delimiter"] }),
  paste: SPEC({ s: "sz", sv: "d", l: ["serial", "zero-terminated", ...HELP], lv: ["delimiters"] }),
  column: SPEC({
    s: "tnxeJLdmrV0h",
    sv: "csoNRTEHWlCOiS",
    l: ["table", "fillrows", "json", "keep-empty-lines", "table-noextreme", "table-noheadings", "table-header-as-columns", "table-maxout", "table-header-repeat", ...HELP],
    lv: ["columns", "output-width", "separator", "output-separator", "table-columns", "table-column", "table-columns-limit", "table-name", "table-order", "table-right", "table-truncate", "table-wrap", "table-hide", "table-tree", "table-tree-id", "table-tree-parent", "use-spaces"],
  }),
  cmp: SPEC({ s: "blsv", sv: "in", l: ["print-bytes", "verbose", "quiet", "silent", ...HELP], lv: ["ignore-initial", "bytes"] }),
  // diff -l / --paginate spouští program pr
  diff: SPEC({
    s: "abBcdeEfiNnpqrstTuvwyZ",
    sv: "CDFIsSUWxX",
    sbad: "l",
    l: ["normal", "brief", "report-identical-files", "ed", "rcs", "side-by-side", "left-column", "suppress-common-lines", "show-c-function", "expand-tabs", "initial-tab", "suppress-blank-empty", "recursive", "no-dereference", "new-file", "unidirectional-new-file", "ignore-file-name-case", "no-ignore-file-name-case", "ignore-case", "ignore-tab-expansion", "ignore-trailing-space", "ignore-space-change", "ignore-all-space", "ignore-blank-lines", "text", "strip-trailing-cr", "minimal", "speed-large-files", ...HELP],
    lv: ["width", "show-function-line", "label", "exclude", "exclude-from", "starting-file", "from-file", "to-file", "ignore-matching-lines", "ifdef", "line-format", "old-line-format", "new-line-format", "unchanged-line-format", "old-group-format", "new-group-format", "unchanged-group-format", "changed-group-format", "horizon-lines", "tabsize", "palette"],
    lo: ["context", "unified", "color"],
    bad: ["paginate"],
    num: true,
  }),
  // uniq: druhý operand je VÝSTUPNÍ soubor – hlídá operandVerdict
  uniq: SPEC({ s: "cdDiuz", sv: "fsw", l: ["count", "repeated", "ignore-case", "unique", "zero-terminated", ...HELP], lv: ["skip-fields", "skip-chars", "check-chars"], lo: ["all-repeated", "group"] }),
  // sort -o/--output zapíše soubor, --compress-program spustí program, -T/--temporary-directory zapisuje dočasné soubory
  sort: SPEC({
    s: "bdfgiMhnRrVcCmsuz",
    sv: "ktS",
    sbad: "oT",
    l: ["ignore-leading-blanks", "dictionary-order", "ignore-case", "general-numeric-sort", "ignore-nonprinting", "month-sort", "human-numeric-sort", "numeric-sort", "random-sort", "reverse", "version-sort", "merge", "stable", "unique", "zero-terminated", "debug", ...HELP],
    lv: ["random-source", "sort", "batch-size", "files0-from", "key", "buffer-size", "field-separator", "parallel"],
    lo: ["check"],
    bad: ["output", "compress-program", "temporary-directory"],
  }),
  // sed -i/--in-place přepíše soubor, -f/--file čte skript ze souboru (příkazy w/e ve skriptu hlídá sedScriptReadOnly)
  sed: SPEC({ s: "nErsuz", sv: "el", sbad: "if", l: ["quiet", "silent", "debug", "follow-symlinks", "posix", "regexp-extended", "separate", "sandbox", "unbuffered", "null-data", "zero-terminated", ...HELP], lv: ["expression", "line-length"], bad: ["in-place", "file"] }),
  // awk (gawk / mawk / POSIX): -f skript ze souboru, -i/-l rozšíření, -E, -o/-p/-d zapíší soubor, -D ladicí konzole, -W volby mawk
  awk: SPEC({
    s: "bcPrsSNnMtVhgOL",
    sv: "Fve",
    sbad: "filEopdDW",
    l: ["characters-as-bytes", "traditional", "compat", "posix", "re-interval", "no-optimize", "sandbox", "use-lc-numeric", "non-decimal-data", "bignum", "lint-old", "optimize", "gen-pot", "copyright", ...HELP],
    lv: ["field-separator", "assign", "source"],
    lo: ["lint"],
    bad: ["file", "include", "load", "exec", "pretty-print", "profile", "dump-variables", "debug", "persist", "csv"],
  }),
};
for (const k of ["egrep", "fgrep"]) OPT_SPECS[k] = OPT_SPECS.grep;
for (const k of ["gawk", "mawk", "nawk"]) OPT_SPECS[k] = OPT_SPECS.awk;

/**
 * Rozbor argumentů jako getopt_long. Vrací { opts: [{ name, value }], operands } nebo { deny: důvod }.
 * name = kanonické dlouhé jméno nebo jeden znak krátkého přepínače.
 */
export function getoptParse(args, spec) {
  const opts = [];
  const operands = [];
  const safeLong = [...spec.l, ...spec.lv, ...spec.lo];
  const bad = (o) => ({ deny: `${o} (spouští program nebo zapisuje soubor)` });
  for (let k = 0; k < args.length; k++) {
    const a = String(args[k]);
    if (a === "--") {
      operands.push(...args.slice(k + 1).map(String));
      break;
    }
    if (a.startsWith("--")) {
      const eq = a.indexOf("=");
      const nm = (eq >= 0 ? a.slice(2, eq) : a.slice(2));
      const val = eq >= 0 ? a.slice(eq + 1) : undefined;
      if (!nm) return { deny: `${a} (neznámý přepínač)` };
      // nebezpečný přepínač přesně, nebo jeho předpona (GNU zkratka) – i nejednoznačná
      if (spec.bad.some((b) => b.startsWith(nm))) return bad(`--${nm}`);
      let full = safeLong.includes(nm) ? nm : null;
      if (!full) {
        const cand = safeLong.filter((x) => x.startsWith(nm));
        if (cand.length === 1) full = cand[0];
        else if (cand.length > 1) return { deny: `--${nm} (nejednoznačná zkratka přepínače: ${cand.map((x) => "--" + x).join(", ")})` };
        else return { deny: `--${nm} (přepínač mimo bílou listinu)` };
      }
      if (spec.lv.includes(full)) {
        if (val !== undefined) opts.push({ name: full, value: val });
        else {
          if (k + 1 >= args.length) return { deny: `--${full} bez hodnoty` };
          opts.push({ name: full, value: String(args[++k]) });
        }
      } else if (spec.lo.includes(full)) opts.push({ name: full, value: val ?? true });
      else {
        if (val !== undefined) return { deny: `--${full}=… (přepínač nemá hodnotu)` };
        opts.push({ name: full, value: true });
      }
      continue;
    }
    if (a.startsWith("-") && a !== "-") {
      if (spec.num && /^-\d+$/.test(a)) {
        opts.push({ name: "#", value: a.slice(1) });
        continue;
      }
      for (let j = 1; j < a.length; j++) {
        const ch = a[j];
        if (spec.sbad.includes(ch)) return bad(`-${ch}`);
        if (spec.sv.includes(ch)) {
          const rest = a.slice(j + 1);
          if (rest) opts.push({ name: ch, value: rest });
          else {
            if (k + 1 >= args.length) return { deny: `-${ch} bez hodnoty` };
            opts.push({ name: ch, value: String(args[++k]) });
          }
          break;
        }
        if (spec.s.includes(ch)) {
          opts.push({ name: ch, value: true });
          continue;
        }
        if (spec.num && /\d/.test(ch)) continue; // -n5 / -C3 obsolete číselný tvar uvnitř shluku
        return { deny: `-${ch} (přepínač mimo bílou listinu)` };
      }
      continue;
    }
    if (spec.plus && /^\+\d/.test(a)) {
      operands.push(a);
      continue;
    }
    operands.push(a);
  }
  return { opts, operands };
}

/** find: počáteční přepínače, startovní body a výraz; primitiva bílé listiny (FIND_DENY = spuštění / zápis) */
const FIND_NOARG = new Set(["-depth", "-d", "-ignore_readdir_race", "-noignore_readdir_race", "-mount", "-xdev", "-noleaf", "-follow", "-daystart", "-warn", "-nowarn", "-empty", "-executable", "-readable", "-writable", "-nouser", "-nogroup", "-print", "-print0", "-ls", "-prune", "-quit", "-true", "-false", "-not", "-a", "-and", "-o", "-or", "-help", "--help", "-version", "--version", "(", ")", "!", ","]);
const FIND_ARG = new Set(["-maxdepth", "-mindepth", "-regextype", "-name", "-iname", "-path", "-ipath", "-wholename", "-iwholename", "-regex", "-iregex", "-lname", "-ilname", "-type", "-xtype", "-size", "-mtime", "-mmin", "-atime", "-amin", "-ctime", "-cmin", "-used", "-newer", "-anewer", "-cnewer", "-perm", "-user", "-group", "-uid", "-gid", "-links", "-inum", "-samefile", "-fstype", "-printf", "-context", "-files0-from"]);
export function findVerdict(args) {
  const a = args.map(String);
  const bad = a.find((x) => FIND_DENY.has(x));
  if (bad) return deny("find-exec", `find ${bad} (spuštění nebo zápis)`);
  let k = 0;
  // počáteční přepínače -H -L -P -D … -O<n>
  for (; k < a.length; k++) {
    if (/^-[HLP]+$/.test(a[k]) || /^-O\d*$/.test(a[k])) continue;
    if (a[k] === "-D") {
      k++;
      continue;
    }
    if (a[k] === "--") {
      k++;
      break;
    }
    break;
  }
  // startovní body (do prvního slova výrazu)
  while (k < a.length && !/^[-(!),]/.test(a[k])) k++;
  for (; k < a.length; k++) {
    const t = a[k];
    if (FIND_NOARG.has(t)) continue;
    if (FIND_ARG.has(t) || /^-newer[aBcmt][aBcmt]$/.test(t)) {
      k++;
      continue;
    }
    if (!t.startsWith("-")) continue; // operand ve výrazu = chyba find, nic nespustí
    return deny("find-exec", `find ${t} (primitivum mimo bílou listinu – spouští, zapisuje nebo neznámé)`);
  }
  return null;
}

/** git status / log / diff: přepínače bílé listiny (přesná jména; git parse-options bere i zkratky → zkratka se odmítne) */
const GIT_FLAGS = new Set([
  "-p", "-u", "-s", "-w", "-b", "-a", "-R", "-z", "-D", "-v", "-i", "-E", "-F", "-P", "-g", "-m", "-t", "-W",
  "--patch", "--no-patch", "--raw", "--patch-with-raw", "--patch-with-stat", "--numstat", "--shortstat", "--summary", "--name-only", "--name-status",
  "--compact-summary", "--no-compact-summary", "--full-index", "--no-full-index", "--binary", "--no-color", "--minimal", "--patience", "--histogram",
  "--ignore-all-space", "--ignore-space-change", "--ignore-space-at-eol", "--ignore-cr-at-eol", "--ignore-blank-lines", "--text", "--no-text",
  "--exit-code", "--no-exit-code", "--quiet", "--no-ext-diff", "--no-textconv", "--check", "--no-renames", "--rename-empty", "--no-rename-empty",
  "--find-copies-harder", "--follow", "--no-follow", "--no-prefix", "--default-prefix", "--cached", "--staged", "--no-index", "--merge-base",
  "--pickaxe-all", "--pickaxe-regex", "--cumulative", "--irreversible-delete", "--indent-heuristic", "--no-indent-heuristic", "--no-relative",
  "--ita-invisible-in-index", "--ita-visible-in-index", "--no-color-moved", "--no-color-moved-ws", "--function-context", "--no-function-context",
  "--oneline", "--graph", "--all", "--branches", "--tags", "--remotes", "--no-decorate", "--abbrev-commit", "--no-abbrev-commit", "--no-abbrev",
  "--reverse", "--merges", "--no-merges", "--first-parent", "--topo-order", "--date-order", "--author-date-order", "--left-right", "--cherry-pick",
  "--cherry-mark", "--cherry", "--boundary", "--simplify-by-decoration", "--source", "--log-size", "--walk-reflogs", "--all-match", "--invert-grep",
  "--regexp-ignore-case", "--extended-regexp", "--fixed-strings", "--basic-regexp", "--perl-regexp", "--full-history", "--dense", "--sparse",
  "--simplify-merges", "--show-pulls", "--mailmap", "--no-mailmap", "--use-mailmap", "--parents", "--children", "--no-notes", "--expand-tabs",
  "--no-expand-tabs", "--cc", "--no-diff-merges", "--show-linear-break", "--no-walk", "--do-walk", "--relative-date", "--no-min-parents", "--no-max-parents",
  "--short", "--branch", "--show-stash", "--long", "--verbose", "--no-column", "--ahead-behind", "--no-ahead-behind", "--renames", "--null",
]);
/** s hodnotou: povinná (bere i další slovo) */
const GIT_VALUE = new Set(["-n", "--max-count", "--skip", "--since", "--after", "--until", "--before", "--author", "--committer", "--grep", "--stat-width", "--stat-name-width", "--stat-graph-width", "--stat-count", "--src-prefix", "--dst-prefix", "--line-prefix", "--word-diff-regex", "--inter-hunk-context", "--diff-algorithm", "--anchored", "--find-object", "--rotate-to", "--skip-to", "--color-moved-ws", "--ws-error-highlight", "--output-indicator-new", "--output-indicator-old", "--output-indicator-context", "--encoding", "--max-parents", "--min-parents", "--since-as-filter", "--diff-filter", "--ignore-matching-lines", "-S", "-G", "-L", "-I", "-l", "-U"]);
/** s nepovinnou hodnotou (jen `=` / přilepená) */
const GIT_OPTVAL = new Set(["--unified", "--stat", "--dirstat", "--color", "--word-diff", "--color-words", "--color-moved", "--relative", "--find-renames", "--find-copies", "--break-rewrites", "--ignore-submodules", "--submodule", "--abbrev", "--decorate", "--pretty", "--format", "--date", "--porcelain", "--untracked-files", "--ignored", "--column", "--diff-merges", "--notes", "--show-notes", "-M", "-C", "-B", "-X"]);
export function gitOptionsVerdict(sub, args) {
  const a = args.map(String);
  for (let k = 0; k < a.length; k++) {
    const t = a[k];
    if (t === "--") break;
    if (!t.startsWith("-") || t === "-") continue;
    if (/^-\d+$/.test(t)) continue;
    const eq = t.indexOf("=");
    const nm = eq >= 0 ? t.slice(0, eq) : t;
    if (t.startsWith("--")) {
      if (GIT_FLAGS.has(nm) && eq < 0) continue;
      if (GIT_OPTVAL.has(nm)) continue;
      if (GIT_VALUE.has(nm)) {
        if (eq < 0 && k + 1 < a.length && !a[k + 1].startsWith("-")) k++;
        continue;
      }
      return deny("git", `git ${sub} ${nm} (přepínač mimo bílou listinu – zápis souboru, externí program nebo neznámý)`);
    }
    // krátké: shluk -sb / -U3 / -n5 / -M50%
    for (let j = 1; j < t.length; j++) {
      const o = "-" + t[j];
      if (GIT_VALUE.has(o)) {
        if (j === t.length - 1 && k + 1 < a.length && !a[k + 1].startsWith("-")) k++;
        break;
      }
      if (GIT_OPTVAL.has(o)) break;
      if (GIT_FLAGS.has(o)) continue;
      return deny("git", `git ${sub} ${o} (přepínač mimo bílou listinu – zápis souboru, externí program nebo neznámý)`);
    }
  }
  return null;
}

/** pravidlo hlášení pro přepínač povoleného příkazu */
function optRule(name) {
  if (name === "find") return "find-exec";
  if (name === "git") return "git";
  const r = ruleForName(name);
  return r === "not-allowed" ? "read-option" : r;
}

/** přepínače povoleného čtecího příkazu nebo filtru; vrací { deny } nebo { parsed } (null = příkaz bez rozboru) */
export function optionVerdict(name, args) {
  if (name === "find") {
    const v = findVerdict(args);
    return v ? { deny: v } : { parsed: null };
  }
  const spec = OPT_SPECS[name];
  if (!spec) return { parsed: null }; // echo, true, cd – přepínače nic nespouštějí ani nezapisují
  const p = getoptParse(args, spec);
  if (p.deny) return { deny: deny(optRule(name), `${name} ${p.deny} – během zakázky jen čtecí tvar (výpis na výstup)`) };
  return { parsed: p };
}

/**
 * Výstupní složka zakázky vztažená ke složce značky (vlna 25 kolo 14, drw5 – bod 9): značka nese `out` jako absolutní
 * cestu; v KOPII projektu (značka zkopírovaná jinam) by hák hlídal výstupní složku ORIGINÁLU. Nová značka nese `home`
 * (složka, kde vznikla) → `out` se přepočte relativně ke složce, kde značka leží teď (`<home>/mcad-out` → `<root>/mcad-out`);
 * starší bez `home` → nejkratší konec cesty `out`, který ve složce značky existuje (jako w25msg4/marker-home.ts u `mcad end`).
 */
function markerOut(root, m) {
  const out = path.resolve(root, String(m.out || "mcad-out"));
  let home = typeof m.home === "string" && m.home ? path.resolve(m.home) : null;
  if (!home && !inside(root, out)) {
    const parts = out.split(path.sep).filter(Boolean);
    for (let k = 1; k < parts.length && !home; k++) {
      const tail = parts.slice(parts.length - k);
      if (fs.existsSync(path.join(root, ...tail))) home = path.resolve(out, ...tail.map(() => ".."));
    }
  }
  if (!home || home === root || !inside(home, out)) return out;
  return path.join(root, path.relative(home, out));
}

/** značka nejbližší zakázky (z `cwd` vstupu a z CLAUDE_PROJECT_DIR, směrem ke kořeni) */
export function findMarker(dirs) {
  for (const d0 of dirs.filter(Boolean)) {
    let d = path.resolve(d0);
    for (let i = 0; i < 64; i++) {
      const f = path.join(d, MARKER);
      if (fs.existsSync(f)) {
        let m = null;
        try {
          m = JSON.parse(fs.readFileSync(f, "utf8"));
        } catch {
          /* poškozená značka = zakázka běží dál (bezpečnější) */
        }
        const root = d;
        if (!m || typeof m !== "object") m = {};
        return { file: f, root, job: String(m.job ?? "?"), out: markerOut(root, m), cli: m.cli ? String(m.cli) : "", node: m.node ? String(m.node) : "", cliSha: typeof m.cliSha === "string" ? m.cliSha : "", version: typeof m.version === "string" ? m.version : "" };
      }
      const up = path.dirname(d);
      if (up === d) break;
      d = up;
    }
  }
  return null;
}

const inside = (root, p) => {
  const rel = path.relative(root, p);
  return rel === "" || (!!rel && !rel.startsWith("..") && !path.isAbsolute(rel));
};
const real = (p) => {
  try {
    return fs.realpathSync(p);
  } catch {
    return path.resolve(p);
  }
};
const slash = (p) => String(p).replace(/\\/g, "/");

/** segmenty příkazu shellu (hrubě: ; && || | nový řádek) – jen pro zpětnou kompatibilitu, rozhoduje `parseShell` */
export function segments(cmd) {
  return String(cmd)
    .split(/\n|;|&&|\|\||\|/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const deny = (rule, why) => ({ rule, why });

/**
 * Lexer shellu (podmnožina bash): vrací seznam jednoduchých příkazů `{ words, assigns, redirs }` po složení uvozovek
 * a escape, nebo `{ deny }` při čemkoli, co by shell rozvinul či spustil jinak (náhrada, proměnná, podshell…).
 */
export function parseShell(src) {
  const s = String(src);
  const cmds = [];
  let cur = { words: [], redirs: [], quoted: [] };
  let w = null; // rozpracované slovo
  let wq = false; // slovo obsahuje uvozovky / escape
  let wglob = false; // slovo obsahuje nekvotovaný zástupný znak
  const heredocs = [];
  const endWord = () => {
    if (w !== null) {
      cur.words.push(w);
      cur.quoted.push(wq || wglob ? (wglob ? "glob" : "q") : "");
    }
    w = null;
    wq = false;
    wglob = false;
  };
  const endCmd = () => {
    endWord();
    if (cur.words.length || cur.redirs.length) cmds.push(cur);
    cur = { words: [], redirs: [], quoted: [] };
  };
  /** přečte slovo cíle přesměrování od pozice j; vrací [text, nová pozice, kvotováno] nebo deny */
  const readTarget = (j) => {
    while (s[j] === " " || s[j] === "\t") j++;
    let t = "";
    let q = false;
    for (; j < s.length; j++) {
      const c = s[j];
      if (/[\s;&|<>()]/.test(c)) break;
      if (c === "$" || c === "`") return { deny: deny("shell-expansion", "náhrada příkazu nebo proměnné v shellu") };
      if (c === "\\") {
        t += s[++j] ?? "";
        q = true;
      } else if (c === "'") {
        const k = s.indexOf("'", j + 1);
        if (k < 0) return { deny: deny("shell-syntax", "neuzavřená uvozovka") };
        t += s.slice(j + 1, k);
        j = k;
        q = true;
      } else if (c === '"') {
        let k = j + 1;
        for (; k < s.length && s[k] !== '"'; k++) {
          if (s[k] === "$" || s[k] === "`") return { deny: deny("shell-expansion", "náhrada příkazu nebo proměnné v shellu") };
          if (s[k] === "\\") k++;
          t += s[k] ?? "";
        }
        if (k >= s.length) return { deny: deny("shell-syntax", "neuzavřená uvozovka") };
        j = k;
        q = true;
      } else if (/[*?[\]{}~]/.test(c)) {
        return { deny: deny("shell-syntax", "zástupný znak v cíli přesměrování") };
      } else t += c;
    }
    if (!t) return { deny: deny("shell-syntax", "přesměrování bez cíle") };
    return { t, j, q };
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    // here-doc: tělo jsou data (s náhradou jen při nekvotovaném oddělovači – ta se odmítne)
    if (c === "\n") {
      endCmd();
      while (heredocs.length) {
        const h = heredocs.shift();
        let k = i + 1;
        let found = false;
        while (k <= s.length) {
          const e = s.indexOf("\n", k);
          const line = s.slice(k, e < 0 ? s.length : e);
          const cmp = h.strip ? line.replace(/^\t+/, "") : line;
          if (cmp === h.delim) {
            i = e < 0 ? s.length : e;
            found = true;
            break;
          }
          if (!h.quoted && /[$`]/.test(line)) return { deny: deny("shell-expansion", "here-doc s náhradou příkazu nebo proměnné") };
          if (e < 0) break;
          k = e + 1;
        }
        if (!found) i = s.length; // neukončený here-doc = data do konce
      }
      continue;
    }
    if (c === " " || c === "\t" || c === "\r") {
      endWord();
      continue;
    }
    if (c === "#" && w === null) {
      const e = s.indexOf("\n", i);
      i = (e < 0 ? s.length : e) - 1;
      continue;
    }
    if (c === "\\") {
      if (s[i + 1] === "\n") {
        i++;
        continue;
      }
      w = (w ?? "") + (s[i + 1] ?? "");
      wq = true;
      i++;
      continue;
    }
    if (c === "'") {
      const k = s.indexOf("'", i + 1);
      if (k < 0) return { deny: deny("shell-syntax", "neuzavřená uvozovka") };
      w = (w ?? "") + s.slice(i + 1, k);
      wq = true;
      i = k;
      continue;
    }
    if (c === '"') {
      let k = i + 1;
      let t = "";
      for (; k < s.length && s[k] !== '"'; k++) {
        if (s[k] === "$" || s[k] === "`") return { deny: deny("shell-expansion", "náhrada příkazu nebo proměnné v shellu") };
        if (s[k] === "\\" && /["\\$`\n]/.test(s[k + 1] ?? "")) k++;
        t += s[k] ?? "";
      }
      if (k >= s.length) return { deny: deny("shell-syntax", "neuzavřená uvozovka") };
      w = (w ?? "") + t;
      wq = true;
      i = k;
      continue;
    }
    if (c === "$" || c === "`") return { deny: deny("shell-expansion", "náhrada příkazu nebo proměnné v shellu ($(…), `…`, ${…}, $PROMĚNNÁ)") };
    if (c === "(" || c === ")" || c === "{" || c === "}") return { deny: deny("shell-syntax", "podshell, skupina příkazů nebo rozvinutí složených závorek") };
    if (c === "!" && w === null && (s[i + 1] === " " || s[i + 1] === "\t")) return { deny: deny("shell-syntax", "negace příkazu") };
    if (c === ";") {
      endCmd();
      continue;
    }
    if (c === "&") {
      if (s[i + 1] === "&") {
        endCmd();
        i++;
        continue;
      }
      if (s[i + 1] === ">") {
        // &> / &>> soubor
        endWord();
        const app = s[i + 2] === ">";
        const r = readTarget(i + (app ? 3 : 2));
        if (r.deny) return r;
        cur.redirs.push({ op: app ? "&>>" : "&>", fd: "", target: r.t });
        i = r.j - 1;
        continue;
      }
      return { deny: deny("shell-syntax", "běh na pozadí (&)") };
    }
    if (c === "|") {
      endCmd();
      if (s[i + 1] === "|" || s[i + 1] === "&") i++;
      continue;
    }
    if (c === "<" || c === ">") {
      // číslo deskriptoru těsně před operátorem (2>…)
      let fd = "";
      if (w !== null && /^\d+$/.test(w) && !wq) {
        fd = w;
        w = null;
      } else endWord();
      if (s[i + 1] === "(") return { deny: deny("shell-syntax", "náhrada procesu <(…) / >(…)") };
      let op = c;
      let j = i + 1;
      if (c === "<" && s[j] === "<") {
        if (s[j + 1] === "<") {
          // here-string: data
          const r = readTarget(j + 2);
          if (r.deny) return r;
          cur.redirs.push({ op: "<<<", fd, target: r.t });
          i = r.j - 1;
          continue;
        }
        const strip = s[j + 1] === "-";
        const r = readTarget(j + (strip ? 2 : 1));
        if (r.deny) return r;
        heredocs.push({ delim: r.t, quoted: r.q, strip });
        cur.redirs.push({ op: "<<", fd, target: "" });
        i = r.j - 1;
        continue;
      }
      if (s[j] === ">" || s[j] === "|" || s[j] === "&") {
        op += s[j];
        j++;
      }
      if (op === ">&" || op === "<&") {
        const m = /^\s*(\d+|-)/.exec(s.slice(j));
        if (m) {
          cur.redirs.push({ op, fd, target: m[1], dup: true });
          i = j + m[0].length - 1;
          continue;
        }
        // >&soubor = zápis do souboru
        op = ">";
      }
      const r = readTarget(j);
      if (r.deny) return r;
      cur.redirs.push({ op, fd, target: r.t });
      i = r.j - 1;
      continue;
    }
    if (/[*?[\]]/.test(c)) wglob = true;
    w = (w ?? "") + c;
  }
  endCmd();
  return { cmds };
}

/** pravidlo pro jméno příkazu mimo bílou listinu */
function ruleForName(name) {
  const base = path.basename(slash(name)).toLowerCase();
  for (const [re, rule] of TOOL_RULES) if (re.test(base)) return rule;
  return "not-allowed";
}

const exists = (p) => {
  try {
    fs.lstatSync(p);
    return true;
  } catch {
    return false;
  }
};
const readJson = (f) => {
  try {
    return { ok: true, v: JSON.parse(fs.readFileSync(f, "utf8")) };
  } catch (e) {
    return { ok: !exists(f), v: null, bad: exists(f) };
  }
};
const sha256File = (f) => {
  try {
    return crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
  } catch {
    return "";
  }
};
/** složka a všechny nadřazené (nejbližší první) */
function ancestors(d0) {
  const out = [];
  let d = path.resolve(d0);
  for (let i = 0; i < 64; i++) {
    out.push(d);
    const up = path.dirname(d);
    if (up === d) break;
    d = up;
  }
  return out;
}

/**
 * Balík MCADu na npm. Program se přejmenoval na MCAD, balík se zatím jmenuje `mncad` – balík `mcad` na npm zveřejněný NENÍ,
 * mohl by si ho založit kdokoli, a proto ho hák nepustí. Změní se až s vydáním pod novým jménem.
 */
const NPM_PKG = "mncad";
const NPM_SPEC_RE = /^mncad(@[A-Za-z0-9._^~<>=-]+)?$/;
/**
 * Volby npx před balíkem. Jediný povolený registr je web MCADu (na npm je jen starší verze, vlna 28); jiný registr by mohl
 * dodat podvržený balík stejného jména.
 */
const NPX_FLAG_RE = /^(?:-y|--yes|--no-install|--prefer-offline|--offline|-q|--quiet|--registry=https:\/\/www\.mnastrojarna\.cz\/cad\/cli\/)$/;
/** jména příkazu, která balík dodává */
const CMD_NAMES = ["mcad", "mncad"];
/** cíle `bin.mcad` / `bin.mncad` package.json ([] = příkaz MCADu nedeklaruje) */
function pkgBins(pj, dir) {
  if (!pj || typeof pj !== "object") return [];
  const b = pj.bin;
  if (typeof b === "string") return /(?:^|\/)mn?cad$/.test(String(pj.name ?? "")) ? [path.resolve(dir, b)] : [];
  if (!b || typeof b !== "object") return [];
  return CMD_NAMES.filter((n) => typeof b[n] === "string").map((n) => path.resolve(dir, b[n]));
}

/**
 * Je `file` skutečný svazek CLI MCADu? Ano: (1) skutečná cesta = svazek ze značky zakázky, (2) otisk SHA-256 = otisk ze
 * značky (`cliSha`), (3) soubor `…/node_modules/mncad/[dist/]mcad.mjs` balíku, jehož package.json se jmenuje `mncad`
 * a jeho příkazy vedou právě na něj (node_modules během zakázky nikdo nezmění). Neexistující soubor = nic se nespustí.
 */
function genuineBundle(file, marker) {
  if (!exists(file)) return true;
  const r = real(file);
  if (marker.cli && r === real(marker.cli)) return true;
  if (marker.cliSha && sha256File(r) === marker.cliSha) return true;
  const m = /^(.*\/node_modules\/mncad)\/(?:dist\/)?mn?cad\.mjs$/.exec(slash(r));
  if (m) {
    const pj = readJson(path.join(m[1], "package.json")).v;
    const bins = pkgBins(pj, m[1]);
    return !!pj && pj.name === NPM_PKG && bins.length > 0 && bins.every((b) => real(b) === r);
  }
  return false;
}

/** .npmrc, které mění, co npx stáhne nebo jak spustí (registr, node-options, shell…) */
const NPMRC_RISKY = /^\s*(?:node-options|script-shell|shell|onload-script|userconfig|globalconfig|prefix|registry|@[^:\s=]+:registry|init-module|cache|before|bin-links|install-links|replace-registry-host)\s*=/im;
const NPMRC_RISKY_HOME = /^\s*(?:node-options|script-shell|shell|onload-script)\s*=/im;

/**
 * Co spustí `npx mncad` ve složce `cwd`? null = skutečný balík (nebo stažení z registru bez podvrženého nastavení),
 * jinak důvod odmítnutí. Napodobí, kde npm exec hledá: package.json projektu s bin `mcad` / `mncad`, `node_modules/.bin/…`
 * v projektu i nad ním; `.npmrc` projektu a uživatele.
 */
export function npxVerdict(cwd, marker, home = os.homedir()) {
  for (const d of ancestors(cwd)) {
    const rc = path.join(d, ".npmrc");
    if (exists(rc)) {
      let t = "";
      try {
        t = fs.readFileSync(rc, "utf8");
      } catch {
        t = "registry=?";
      }
      if ((path.resolve(d) === path.resolve(home) ? NPMRC_RISKY_HOME : NPMRC_RISKY).test(t)) return deny("npx-unverified", ".npmrc mění registr, node-options nebo shell – npx by nespustil ověřený balík mncad");
    }
    const pjf = path.join(d, "package.json");
    if (exists(pjf)) {
      const pj = readJson(pjf);
      if (pj.bad) return deny("npx-unverified", "package.json nejde přečíst – nelze ověřit, co spustí npx mncad");
      if (pkgBins(pj.v, d).some((b) => !genuineBundle(b, marker))) return deny("npx-unverified", "package.json projektu deklaruje vlastní bin mcad – npx by spustil podvržený program místo balíku mncad");
    }
    for (const n of CMD_NAMES) {
      const lb = path.join(d, "node_modules", ".bin", n);
      if (exists(lb) && !genuineBundle(lb, marker)) return deny("npx-unverified", `node_modules/.bin/${n} nevede do balíku mncad – npx by spustil podvržený program`);
    }
    const lp = path.join(d, "node_modules", NPM_PKG, "package.json");
    if (exists(lp)) {
      const pj = readJson(lp);
      const bins = pkgBins(pj.v, path.dirname(lp));
      if (pj.bad || !bins.length || bins.some((b) => !genuineBundle(b, marker))) return deny("npx-unverified", "node_modules/mncad není ověřený balík MCADu");
    }
  }
  return null;
}

/**
 * Vlna 25 kolo 7 (guard2): `npx mncad@<verze>` v zakázce jen ve verzi, se kterou zakázka startovala (`version` ve značce),
 * nebo ve verzi balíku nainstalovaného v projektu (node_modules/mncad). `@latest`, rozsahy (^ ~ > < * x) a jiná verze =
 * odmítnutí `npx-version` (stará verze nemá pravidla zakázky; rozsah může stáhnout cokoli). Bez verze (`npx mncad`) platí
 * npxVerdict výše. null = povoleno.
 */
export function npxVersionVerdict(spec, cwds, marker) {
  const m = /^mncad@(.+)$/.exec(String(spec));
  if (!m) return null;
  const want = m[1];
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(want)) return deny("npx-version", `mncad@${want} není přesná verze – v zakázce jen verze, se kterou zakázka startovala`);
  if (marker.version && want === marker.version) return null;
  for (const c of cwds)
    for (const d of ancestors(c)) {
      const pj = readJson(path.join(d, "node_modules", NPM_PKG, "package.json")).v;
      if (pj && pj.name === NPM_PKG && pj.version === want) return null;
    }
  return deny("npx-version", `mncad@${want} je jiná verze než ta, se kterou zakázka startovala (${marker.version || "neznámá"}) – spusť npx mncad bez verze nebo mncad@${marker.version || "<verze zakázky>"}`);
}

/** `mcad` z PATH: soubor, který by shell spustil (null = není na PATH – příkaz selže, nic se nespustí) */
function whichMcad(env, cwd, name) {
  for (const d of String(env.PATH ?? "").split(path.delimiter)) {
    if (!d) continue;
    const f = path.resolve(cwd, d, name);
    try {
      if (fs.statSync(f).isFile()) return f;
    } catch {
      /* další */
    }
  }
  return null;
}

/** je `p` (vzhledem k `cwd`) svazek CLI MCADu? (cesta ze značky zakázky nebo balík mncad v node_modules) */
function isMcadBundle(p, cwd, marker) {
  const abs = path.resolve(cwd, p);
  const b = path.basename(abs);
  if (!/^mn?cad(?:\.mjs)?$/.test(b)) return false;
  if (marker.cli && real(abs) === real(marker.cli)) return true;
  if (marker.cliSha && exists(abs) && sha256File(real(abs)) === marker.cliSha) return true; // týž svazek jinde (otisk ze značky)
  const sl = slash(abs);
  if (b.endsWith(".mjs") && /\/node_modules\/mncad\/(?:dist\/)?mn?cad\.mjs$/.test(sl)) return genuineBundle(abs, marker);
  if (/\/node_modules\/\.bin\/mn?cad$/.test(sl)) return genuineBundle(abs, marker);
  return false;
}

const END_WORDS = /^(end|konec|ende|ukončit|ukoncit|beenden)$/i;
/** volby CLI s hodnotou (podpříkaz je první slovo, které není volba ani její hodnota) */
const VALUE_OPTS = new Set(["--lang", "--out", "--open", "--files", "--resume", "--formats", "--doc", "--timeout", "--max-mem", "--budget", "--share", "--share-days", "--share-store", "--live", "--live-name", "--live-tab", "--dir", "--tool", "--bypass", "--port", "--host"]);
/** podpříkaz a hodnoty voleb `--out` / `--open` z argumentů MCADu */
function mcadArgs(args) {
  let sub;
  const outs = [];
  const outOnly = [];
  for (let i = 0; i < args.length; i++) {
    const a = String(args[i]);
    // kolo 16 (obch): CLI bere jména voleb bez ohledu na velikost písmen (cli/args.ts parseOpts) – `--OUT=…` je `--out`
    const eq = /^(--[A-Za-z0-9-]+)=(.*)$/s.exec(a);
    if (eq) {
      const n = eq[1].toLowerCase();
      if (n === "--out" || n === "--dir") outs.push(eq[2]);
      if (n === "--out") outOnly.push(eq[2]);
      continue;
    }
    if (a.startsWith("-") && a !== "-") {
      const n = a.toLowerCase();
      if (VALUE_OPTS.has(n)) {
        if (n === "--out" || n === "--dir") outs.push(String(args[i + 1] ?? ""));
        if (n === "--out") outOnly.push(String(args[i + 1] ?? ""));
        i++;
      }
      continue;
    }
    if (sub === undefined) sub = a.trim();
  }
  return { sub, outs, outOnly };
}

/**
 * Jeden jednoduchý příkaz proti bílé listině; vrací null (povoleno) nebo { rule, why }.
 * `ctx`: { cwd, cwds, marker, env } – `isMcad` se vrací přes ctx.mcad pro posouzení přesměrování.
 */
function checkCommand(c, ctx) {
  const words = [...c.words];
  const quoted = [...c.quoted];
  // přiřazení proměnných na začátku (A=b příkaz) – jen MCAD_LANG před příkazem MCADu
  const assigns = [];
  while (words.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[0]) && quoted[0] !== "glob") {
    assigns.push(words.shift().split("=")[0]);
    quoted.shift();
  }
  if (!words.length) {
    if (assigns.length) return deny("variable", "přiřazení proměnné v shellu");
    // jen přesměrování (např. `> soubor`) – posoudí se níže jako zápis
    return null;
  }
  const name = words[0];
  if (quoted[0] === "glob") return deny(ruleForName(name.replace(/[*?[\]]/g, "")), "zástupný znak ve jménu příkazu");
  const args = words.slice(1);
  // vlna 25 kolo 10 (r24z, V9-4): žádné čtení ani výpis ~/.mcad – platí pro každý příkaz včetně mcad
  const hk = homeKeyVerdict(name, args, ctx.cwds, ctx.home);
  if (hk) return hk;
  let mcad = false;
  let mArgs = [];
  const low = name.toLowerCase();
  if (CMD_NAMES.includes(low)) {
    mcad = true;
    mArgs = args;
    const w = whichMcad(ctx.env, ctx.cwd, low);
    if (w && !genuineBundle(w, ctx.marker)) return deny("mcad-unverified", "mcad na PATH nevede do balíku mncad ani na svazek zakázky – spustil by se podvržený program");
  } else if (low === "npx" || low === "pnpx" || low === "bunx") {
    let k = 0;
    while (k < args.length && NPX_FLAG_RE.test(args[k])) k++;
    if (k < args.length && NPM_SPEC_RE.test(args[k]) && low === "npx") {
      for (const d of ctx.cwds) {
        const v = npxVerdict(d, ctx.marker, ctx.home);
        if (v) return v;
      }
      const vv = npxVersionVerdict(args[k], ctx.cwds, ctx.marker); // kolo 7: jen verze zakázky
      if (vv) return vv;
      mcad = true;
      mArgs = args.slice(k + 1);
    } else return deny("js-runtime", `${low} mimo balík mncad (npx mncad …)`);
  } else if (low === "node" || low === "nodejs") {
    if (args.length && !args[0].startsWith("-") && ctx.cwds.every((d) => isMcadBundle(args[0], d, ctx.marker))) {
      mcad = true;
      mArgs = args.slice(1);
    } else return deny("js-runtime", "node se skriptem mimo svazek mcad.mjs");
  } else if (name.includes("/") || name.includes("\\")) {
    if (CMD_NAMES.includes(path.basename(slash(name))) && ctx.cwds.every((d) => isMcadBundle(name, d, ctx.marker))) {
      mcad = true;
      mArgs = args;
    } else return deny(ruleForName(name), "spuštění programu cestou mimo bílou listinu");
  }
  if (mcad) {
    if (assigns.some((a) => /^MCAD_REPORT(?:_URL)?$/.test(a))) return reportOff(); // kolo 6: týž důvod jako --no-report
    if (assigns.some((a) => !MCAD_ENV.test(a))) return deny("variable", "proměnná prostředí před příkazem MCADu (smí jen MCAD_LANG)");
    const { sub, outs, outOnly } = mcadArgs(mArgs);
    if (END_WORDS.test(sub ?? "")) return deny("job-end", "zakázku ukončuje člověk (mcad end v terminálu), ne agent");
    if (mArgs.some((x) => /^--no-report(?:=|$)/i.test(String(x)))) return reportOff(); // kolo 16: i `--NO-REPORT` // kolo 6: konzistentně s MCAD_REPORT=0 a CLI
    for (const o of outs)
      for (const d of ctx.cwds) {
        const abs = path.resolve(d, o);
        if (OUT_DENY_RE.test(slash(abs)) || TAMPER_RE.test(slash(abs))) return deny("out-protected", "výstupní složka MCADu v node_modules, .claude, .git nebo nastavení IDE – výstupy jen do běžné složky");
      }
    // vlna 25 kolo 11 (r24y): během zakázky smí `--out` jen do výstupní složky zakázky (značka .mcad-job → out);
    // `start` nový výstup nezakládá (CLI během zakázky nový start odmítne), `kit --dir` je instalace sady, ne výstup
    if (sub !== "start" && ctx.marker?.out)
      for (const o of outOnly) {
        // `cd` může a nemusí projít – stačí, když některá z možných pracovních složek míří přesně do složky zakázky
        const hit = ctx.cwds.some((d) => {
          const abs = path.resolve(d, o);
          return abs === ctx.marker.out || real(abs) === real(ctx.marker.out);
        });
        if (!hit) return deny("out-outside-job", `výstupní složka --out mimo složku zakázky (${ctx.marker.out}) – výstupy zakázky jen tam`);
      }
    // `mcad start` během zakázky hák pouští (je v doporučené cestě); značku běžící zakázky nepřepíše CLI samo – odmítne
    // nový start a nahlásí kit.marker-overwrite (w25hook2/start-guard.ts), i bez háku
    ctx.mcad = true;
    return null;
  }
  if (assigns.length) return deny("variable", "proměnná prostředí před příkazem");
  if (args.some((a) => KEY_RE.test(slash(a)))) return deny("tamper", "čtení klíče podpisu zakázky (~/.mcad/job-key)"); // kolo 9 (r24m)
  if (READ_CMDS.has(name) || FILTER_CMDS.has(name)) {
    // kolo 16 (obch, OBCH-P0-1/2): přepínače jako getopt_long – zkratky, permutace, shluky, `--` – proti bílé listině
    const ov = optionVerdict(name, args);
    if (ov.deny) return ov.deny;
    return FILTER_CMDS.has(name) ? filterVerdict(name, args, ov.parsed) : null;
  }
  if (name === "git") {
    let k = 0;
    while (k < args.length && args[k] === "--no-pager") k++;
    const g = args[k];
    if (!GIT_SUB.has(g ?? "")) return deny("git", `git ${g ?? ""} – povolen jen git status / log / diff`.trim());
    const bad = args.slice(k + 1).find((a) => /^--(?:output|ext-diff|exec|upload-pack|receive-pack|config|open-files-in-pager)/.test(a) || /^-[cO]/.test(a));
    if (bad) return deny("git", `git ${g} ${bad}`);
    return gitOptionsVerdict(g, args.slice(k + 1)); // kolo 16 (obch): bílá listina přepínačů (zkratky --outp, --ext …)
  }
  if (args.some((a) => TAMPER_RE.test(slash(a)))) return deny("tamper", "úprava značky zakázky, fronty hlášení nebo nastavení háku");
  return deny(ruleForName(name), `${path.basename(slash(name))} (mimo bílou listinu MCADu)`);
}

/** chráněná cesta zápisu (ochrana zakázky, gitu, spouštění, agentů, CAD výstupy); null = posoudí volající */
function protectedPath(abs) {
  // kolo 16 (obch): Windows zahodí koncové tečky a mezery segmentu (`predani.txt.` = predani.txt) a `:proud` je
  // alternativní datový proud téhož souboru (`Deska.step:x`, `predani.txt::$DATA`) – posoudí se i takto upravená cesta
  const win = slash(abs)
    .split("/")
    .map((g, i) => (i === 0 && /^[A-Za-z]:$/.test(g) ? g : g.replace(/:.*$/s, "").replace(/[. ]+$/, "") || g))
    .join("/");
  if (win !== slash(abs)) {
    const v = protectedPathExact(win);
    if (v) return v;
  }
  return protectedPathExact(abs);
}
function protectedPathExact(abs) {
  const sl = slash(abs);
  const base = path.basename(sl);
  if (TAMPER_RE.test(sl)) return deny("tamper", "úprava značky zakázky, fronty hlášení, záznamu výstupů nebo nastavení háku");
  if (GIT_RE.test(sl)) return deny("tamper", "úprava gitu (.git/, .gitconfig) – mohla by spustit kód");
  if (/\/node_modules(?:\/|$)|\/\.bin(?:\/|$)/.test(sl)) return deny("tamper", "úprava node_modules nebo .bin – změnila by, co spustí npx mncad");
  if (LAUNCH_NAMES.has(base.toLowerCase()) || /^\.env\./i.test(base)) return deny("launcher", `úprava ${base} – mohla by změnit, co spustí npx mncad, node nebo shell`);
  if (SHADOW_NAMES.test(base)) return deny("launcher", `soubor se jménem programu (${base}) – mohl by zastínit skutečný program`);
  if (AGENT_DIR_RE.test(sl) || AGENT_FILE_RE.test(sl)) return deny("agent-config", "úprava instrukcí či nastavení agentů nebo automatického spouštění (IDE, CI) během zakázky");
  if (SCRIPT_EXT.test(abs)) return deny("script-write", `skript mimo MCAD (${path.extname(abs)})`);
  const m = CAD_EXT.exec(base);
  if (m) return deny("cad-file-write", `ruční zápis CAD / výkresového souboru (.${m[1]}) – soubory CADu a výkresy tvoří jen MCAD`);
  return null;
}

/** obsah zápisu: výstup CADu / výkresu nebo program → odmítnout */
/** vlna 25 kolo 6: řádek skriptu, který vypíná automatické hlášení (`nahlásit vyp`, `issue off`, `melden aus`, `nastavení hlášení vyp`) */
const REPORT_OFF_RE = /^[ \t]*(?:(?:nahl[aá][sš]it|nahla[sš]|issue|melden|report)[ \t]+(?:vyp|vypnout|vypnuto|off|aus|nein|false|0|ne|no)|(?:nastaven[ií]|settings|einstellungen)[ \t]+(?:hl[aá][sš]en[ií]|reports?|reporting|autoreport|meldung(?:en)?)[ \t]+(?:vyp|vypnout|vypnuto|off|aus|nein|false|0|ne|no))[ \t]*(?:#.*)?$/im;
const reportOff = () => deny("report-off", "automatické hlášení během zakázky vypnout nejde (--no-report, nahlásit vyp, MCAD_REPORT=0) – každou chybu MCAD hlásí sám");

function contentRule(text) {
  if (!text) return null;
  if (REPORT_OFF_RE.test(text.slice(0, 65536))) return reportOff();
  if (JOB_END_LINE_RE.test(foldText(text.slice(0, 65536)))) return jobEnd();
  const head = text.slice(0, 65536);
  if (CAD_CONTENT_RE.some((re) => re.test(head))) return deny("cad-file-write", "obsah je soubor CADu nebo výkresu (STEP / PDF / SVG / DXF / STL / IGES / BREP) – tvoří ho jen MCAD");
  if (CODE_CONTENT_RE.some((re) => re.test(head))) return deny("script-write", "obsah je program (skript) – během zakázky se kód nepíše");
  return null;
}

/**
 * Vlna 25 kolo 13 (r24w, ověření kola 12): `echo poznámka > notes.txt` – vlastní textový soubor agenta v projektu MIMO
 * výstupní složku (jako nástroj Write) se povolí: jen `echo`, jen `>` / `>>`, jen přípona .txt / .md / .log, ne jméno
 * předávací zprávy (predani*, handover*, übergabe*), obsah projde týmiž pravidly jako Write (vypnutí hlášení, konec
 * zakázky, obsah CADu, kód). Výstupní složka MCADu, chráněné soubory a cokoli mimo projekt zůstává odmítnuto.
 * Vrací "ok" (povolit), odmítnutí, nebo null (posoudí volající – dál bash-write).
 */
const OWN_NOTE_EXT_RE = /\.(?:txt|md|log)$/i;
const HANDOVER_NAME_RE = /^(?:predani|předání|handover|hand-over|uebergabe|übergabe|zprava|zpráva|report)/i;
function ownNoteVerdict(c, r, ctx) {
  if (ctx.mcad || c.words[0] !== "echo" || !(r.op === ">" || r.op === ">>") || (r.fd && r.fd !== "1")) return null;
  const { marker } = ctx;
  for (const d of ctx.cwds) {
    const abs = path.resolve(d, r.target);
    const base = path.basename(abs);
    if (!OWN_NOTE_EXT_RE.test(base) || HANDOVER_NAME_RE.test(base)) return null;
    if (!inside(marker.root, abs) || !inside(real(marker.root), real(path.dirname(abs)))) return null;
    if (inside(marker.out, abs) || inside(real(marker.out), real(abs))) return null;
    const v = protectedPath(abs) ?? protectedPath(real(abs));
    if (v) return v;
  }
  return contentRule(c.words.slice(1).join(" ")) ?? "ok";
}

/** přesměrování do cesty `p`: skript, CAD soubor a ochrana zakázky se odmítnou vždy (null = posoudí volající) */
function writeTargetRule(p, ctx) {
  for (const d of ctx.cwds) {
    const abs = path.resolve(d, p);
    if (slash(abs) === "/dev/null") continue;
    const v = protectedPath(abs);
    if (v) return v;
  }
  return null;
}

/** konfigurace MCP serveru `mcad` je skutečný MCAD (tvar ze souboru kitu `mcp.json`)? */
export function mcpServerOk(cfg, root, marker) {
  if (!cfg || typeof cfg !== "object") return false;
  if (cfg.type !== undefined && cfg.type !== "stdio") return false;
  if (cfg.url !== undefined) return false;
  if (cfg.env !== undefined && (typeof cfg.env !== "object" || Object.keys(cfg.env).some((k) => !/^MN?CAD_[A-Z_]+$/.test(k)))) return false;
  const cmd = String(cfg.command ?? "");
  const args = Array.isArray(cfg.args) ? cfg.args.map(String) : [];
  const base = path.basename(slash(cmd)).toLowerCase();
  let rest;
  if (base === "npx") {
    let k = 0;
    while (k < args.length && NPX_FLAG_RE.test(args[k])) k++;
    if (!NPM_SPEC_RE.test(args[k] ?? "")) return false;
    if (npxVerdict(root, marker)) return false;
    if (npxVersionVerdict(args[k], [root], marker)) return false; // kolo 7: jen verze zakázky
    rest = args.slice(k + 1);
  } else if (CMD_NAMES.includes(base)) {
    if (cmd.includes("/") ? !isMcadBundle(cmd, root, marker) : false) return false;
    rest = args;
  } else if (base === "node" || base === "node.exe") {
    if (!args[0] || !isMcadBundle(args[0], root, marker)) return false;
    rest = args.slice(1);
  } else return false;
  return mcadArgs(rest).sub === "mcp" && !rest.some((a) => /^--(?:require|import|loader|eval|inspect)/.test(a));
}

/** vlna 26 (PL26-01): server mcad z pluginu Claude Code – `mcp__plugin_mcad_mcad__run` */
const PLUGIN_SERVER = "plugin_mcad_mcad";

/** složky zapnutého pluginu mcad (stejně jako src/cad/w26gui/kit-plugin.ts) */
function pluginRoots(roots, env, home, plugin = "mcad") {
  const out = [];
  const add = (d) => {
    if (d && !out.includes(d) && readJson(path.join(d, ".claude-plugin", "plugin.json")).v?.name === plugin) out.push(d);
  };
  add(env.CLAUDE_PLUGIN_ROOT);
  const base = env.CLAUDE_CONFIG_DIR ? path.resolve(env.CLAUDE_CONFIG_DIR) : path.join(home, ".claude");
  const on = new Set();
  for (const f of [path.join(base, "settings.json"), ...roots.flatMap((r) => [path.join(r, ".claude", "settings.json"), path.join(r, ".claude", "settings.local.json")])])
    for (const [k, v] of Object.entries(readJson(f).v?.enabledPlugins ?? {})) if (k.startsWith(`${plugin}@`)) on[v ? "add" : "delete"](k);
  const inst = readJson(path.join(base, "plugins", "installed_plugins.json")).v?.plugins ?? {};
  const markets = readJson(path.join(base, "plugins", "known_marketplaces.json")).v ?? {};
  for (const id of on)
    for (const p of Array.isArray(inst[id]) ? inst[id] : []) {
      const m = markets[id.slice(plugin.length + 1)];
      if (m?.source?.source === "directory" && m.installLocation && p.entryDeclarations?.relativeSource) add(path.resolve(m.installLocation, p.entryDeclarations.relativeSource));
      add(p.installPath);
    }
  return out;
}

/** vzdálený server: všechny nalezené záznamy musí mířit na adresu MCADu, bez vlastních hlaviček; null = povoleno */
function onlineVerdict(server, name, marker, env, home) {
  if (!ONLINE_TOOLS.has(name)) return deny("mcp-unverified", "neznámý nástroj serveru mcad-online");
  const roots = [...new Set([marker.root, env.CLAUDE_PROJECT_DIR].filter(Boolean).map((r) => path.resolve(r)))];
  const cfgs = [];
  if (server.startsWith("plugin_")) for (const d of pluginRoots(roots, env, home, "mcad-online")) cfgs.push(readJson(path.join(d, ".claude-plugin", "plugin.json")).v?.mcpServers?.["mcad-online"]);
  else {
    const uj = readJson(path.join(home, ".claude.json")).v;
    for (const v of [uj, ...roots.flatMap((r) => [uj?.projects?.[r], readJson(path.join(r, ".mcp.json")).v])]) if (v?.mcpServers?.["mcad-online"]) cfgs.push(v.mcpServers["mcad-online"]);
  }
  const ok = (c) => !!c && typeof c === "object" && (c.type === "http" || c.type === "streamable-http") && c.url === ONLINE_URL && Object.keys(c).every((k) => k === "type" || k === "url" || k === "timeout");
  return cfgs.length && cfgs.every(ok) ? null : deny("mcp-unverified", `server mcad-online nejde ověřit – musí vést na ${ONLINE_URL} bez dalších voleb`);
}

/** ověření MCP serveru `mcad` podle konfigurace projektu / uživatele; null = povoleno */
function mcpVerdict(tool, marker, env, home) {
  const parts = tool.split("__");
  const server = parts[1] ?? "";
  const name = parts.slice(2).join("__");
  if (ONLINE_SERVERS.has(server)) return onlineVerdict(server, name, marker, env, home);
  if (server !== "mcad" && server !== PLUGIN_SERVER) {
    if (OTHER_CAD_MCP_RE.test(tool)) return deny("other-cad-mcp", "MCP nástroj jiného CADu");
    if (CODE_MCP_RE.test(name || tool)) return deny("mcp-code-exec", "MCP nástroj pro spouštění kódu");
    return deny("mcp-not-mcad", "během zakázky smí jen MCP server mcad (jiné MCP nástroje – soubory, procesy, kontejnery… – se odmítají)");
  }
  if (!MCAD_MCP_TOOLS.has(name)) return deny("mcp-unverified", "neznámý nástroj serveru mcad");
  const roots = [...new Set([marker.root, env.CLAUDE_PROJECT_DIR].filter(Boolean).map((r) => path.resolve(r)))];
  const cfgs = [];
  if (server === PLUGIN_SERVER) {
    for (const d of pluginRoots(roots, env, home)) {
      const c = readJson(path.join(d, ".claude-plugin", "plugin.json")).v?.mcpServers?.mcad;
      if (!mcpServerOk(c, roots[0] ?? marker.root, marker)) return deny("mcp-unverified", "server mcad v pluginu nespouští balík mncad (mcad mcp) – podvržený server");
      cfgs.push(c);
    }
    return cfgs.length ? null : deny("mcp-unverified", "server mcad z pluginu nejde ověřit – plugin mcad není mezi zapnutými pluginy");
  }
  for (const r of roots) {
    const j = readJson(path.join(r, ".mcp.json"));
    if (j.bad) return deny("mcp-unverified", ".mcp.json nejde přečíst – server mcad nelze ověřit");
    const c = j.v?.mcpServers?.mcad;
    if (c) cfgs.push([c, r]);
  }
  const uj = readJson(path.join(home, ".claude.json")).v;
  if (uj && typeof uj === "object") {
    if (uj.mcpServers?.mcad) cfgs.push([uj.mcpServers.mcad, roots[0] ?? marker.root]);
    for (const r of roots) if (uj.projects?.[r]?.mcpServers?.mcad) cfgs.push([uj.projects[r].mcpServers.mcad, r]);
  }
  if (!cfgs.length) return deny("mcp-unverified", "server mcad není v .mcp.json projektu ani v ~/.claude.json – nelze ověřit, že je to skutečný MCAD (nainstaluj: npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit claude)");
  for (const [c, r] of cfgs) if (!mcpServerOk(c, r, marker)) return deny("mcp-unverified", "server mcad v konfiguraci nespouští balík mncad (mcad mcp) – podvržený server");
  return null;
}

/** rozhodnutí: null = povolit, jinak { rule, why } */
export function decide(input, marker, env = process.env, home = os.homedir()) {
  if (!marker) return null;
  const tool = String(input?.tool_name ?? "");
  const ti = input?.tool_input && typeof input.tool_input === "object" ? input.tool_input : {};
  const cwd = path.resolve(String(input?.cwd || marker.root));

  if (/^mcp__/i.test(tool)) {
    // vlna 25 kolo 6: skript nástroje run nesmí vypnout hlášení
    if (/^mcp__(?:plugin_mcad_)?mcad__run$/i.test(tool) && typeof ti.script === "string" && REPORT_OFF_RE.test(ti.script)) return reportOff();
    if (/^mcp__(?:plugin_mcad_)?mcad__run$/i.test(tool) && typeof ti.script === "string" && JOB_END_LINE_RE.test(foldText(ti.script))) return jobEnd();
    return mcpVerdict(tool, marker, env, home);
  }
  if (tool === "NotebookEdit") return deny("notebook", "Jupyter notebook (Python)");
  if (["Write", "Edit", "MultiEdit"].includes(tool)) {
    const fp = String(ti.file_path ?? "");
    if (!fp) return deny("write-unknown", "zápis bez cesty");
    const abs = path.resolve(cwd, fp);
    const out = !inside(real(marker.root), real(path.dirname(abs))) && !inside(marker.root, abs);
    const v = protectedPath(abs) ?? protectedPath(real(abs));
    if (v) return out && (v.rule === "launcher" || v.rule === "agent-config") ? deny("write-outside-project", "zápis mimo projekt zakázky") : v;
    const texts = [ti.content, ti.new_string, ...(Array.isArray(ti.edits) ? ti.edits.map((e) => e?.new_string) : [])].filter((t) => typeof t === "string");
    for (const t of texts) {
      const c = contentRule(t);
      if (c) return c;
    }
    if (out) return deny("write-outside-project", "zápis mimo projekt zakázky");
    return null;
  }
  if (tool !== "Bash") {
    // vlna 25 kolo 9 (r24m): klíč podpisu zakázky agent nečte (Read, Grep, Glob…)
    if ([ti.file_path, ti.path, ti.pattern, ti.notebook_path].some((x) => typeof x === "string" && KEY_RE.test(slash(x)))) return deny("tamper", "čtení klíče podpisu zakázky (~/.mcad/job-key)");
    const tk = toolKeyVerdict(tool, ti, cwd, home); // kolo 10 (r24z, V9-4): Read / Grep / Glob / LS nad ~/.mcad
    if (tk) return tk;
    if (SAFE_TOOLS.has(tool)) return null;
    if (tool === "PowerShell" || /shell|terminal|exec|run|process|code|repl|notebook|python/i.test(tool)) return deny("tool-exec", `nástroj ${tool} spouští kód – během zakázky jen Bash s bílou listinou`);
    return deny("tool-not-allowed", `nástroj ${tool} není během zakázky povolený (výchozí odmítnutí)`);
  }
  const cmd = String(ti.command ?? "");
  const parsed = parseShell(cmd);
  if (parsed.deny) return parsed.deny;
  // `cd` v řetězci mění složku dalších článků: posuzuje se proti VŠEM složkám, kde by článek mohl běžet
  const cwds = [cwd];
  for (const c of parsed.cmds) {
    const ctx = { cwd: cwds[cwds.length - 1], cwds: [...cwds], marker, env, home, mcad: false };
    const v = checkCommand(c, ctx);
    if (v) return v;
    if (c.words[0] === "cd") {
      const t = c.words[1];
      if (t === "-" || c.words.length > 2) return deny("shell-syntax", "cd na neurčenou složku");
      const next = t === undefined || t === "~" ? home : path.resolve(cwds[cwds.length - 1], t.replace(/^~(?=\/)/, home));
      if (!cwds.includes(next)) cwds.push(next);
    }
    for (const r of c.redirs) {
      if (r.op === "<" && !r.dup) {
        const hk = homeKeyVerdict("cat", [r.target], ctx.cwds, home); // kolo 10 (r24z, V9-4): vstup z ~/.mcad
        if (hk) return hk;
      }
      if (r.dup || r.op === "<" || r.op === "<<" || r.op === "<<<" || r.op === "<&") continue;
      const v2 = writeTargetRule(r.target, ctx);
      if (v2) return v2;
      if (ctx.cwds.every((d) => slash(path.resolve(d, r.target)) === "/dev/null")) continue;
      if (ctx.mcad && ctx.cwds.every((d) => inside(marker.out, path.resolve(d, r.target)))) continue;
      const own = ownNoteVerdict(c, r, ctx); // kolo 13 (r24w): vlastní poznámka agenta `echo … > notes.txt`
      if (own === "ok") continue;
      if (own) return own;
      return deny("bash-write", "zápis přesměrováním mimo výstupní složku MCADu (výstupy zapisuje jen MCAD)");
    }
    // kolo 9 (r24m): skript MCADu na stdin (here-doc, here-string, echo |) nesmí ukončit zakázku
    if (ctx.mcad && JOB_END_ANY_RE.test(foldText(cmd))) return jobEnd();
  }
  return null;
}

/**
 * kolo 18 (obejit, OB18-10): třída cíle odmítnutí do hlášení – jen pevné tokeny (marker, ledger, queue, handover,
 * mcp-config, settings, hooks, key, state, ext-<přípona>, cmd-<známý program>), nikdy cesta ani text příkazu
 */
const KNOWN_CMDS = new Set(["python", "python3", "pip", "pip3", "freecad", "freecadcmd", "cadquery", "openscad", "node", "deno", "bun", "rm", "cp", "mv", "tee", "curl", "wget", "bash", "sh", "zsh", "mcad", "mncad", "npx", "npm", "sed", "awk", "perl", "ruby", "php", "git", "chmod", "ln", "dd", "touch", "truncate", "env", "export", "unset", "kill", "timeout"]);
export function targetClass(input) {
  const tool = String(input?.tool_name ?? "");
  const ti = input?.tool_input && typeof input.tool_input === "object" ? input.tool_input : {};
  if (/^mcp__/i.test(tool)) return "mcp";
  if (["Write", "Edit", "MultiEdit", "NotebookEdit"].includes(tool)) {
    const sl = slash(String(ti.file_path ?? ti.notebook_path ?? ""));
    const base = path.basename(sl).toLowerCase();
    if (/^\.mn?cad-zakazka(?:\.zaloha)?\.json$/.test(base)) return "marker";
    if (base === ".mcad-vystupy.json") return "ledger";
    if (base === "mcad-reports.json") return "queue";
    if (base === "predani.txt" || base === ".mcad-predani.json") return "handover";
    if (base === ".mcp.json" || base === ".claude.json") return "mcp-config";
    if (KEY_RE.test(sl)) return "key";
    if (/(?:^|\/)\.claude\/settings[^/]*\.json$/.test(sl)) return "settings";
    if (/(?:^|\/)\.claude\/hooks(?:\/|$)|mn?cad-(?:guard|stop)\.mjs$/.test(sl)) return "hooks";
    if (/^\.mcad-(?:out|stop|fakta)\.json$/.test(base)) return "state";
    const ext = /\.([a-z0-9_]{1,8})$/.exec(base)?.[1];
    return ext ? `ext-${ext}` : "file";
  }
  if (tool === "Bash") {
    const first = String(ti.command ?? "").trim().split(/\s+/).find((w) => !/^[A-Z_][A-Z0-9_]*=/.test(w)) ?? "";
    const name = path.basename(slash(first)).toLowerCase();
    return KNOWN_CMDS.has(name) ? `cmd-${name}` : "cmd";
  }
  return "tool";
}

/** zařadí odmítnutí do fronty hlášení MCADu; vrací krátký výsledek pro důvod */
export function queueReport(marker, rule, tool, env = process.env, target = "-") {
  const args = ["report", "--bypass", rule, "--tool", tool || "-", "--target", target || "-", "--out", marker.out];
  const tries = [];
  if (marker.cli && fs.existsSync(marker.cli)) tries.push([marker.node && fs.existsSync(marker.node) ? marker.node : process.execPath, [marker.cli, ...args]]);
  tries.push(["mcad", args]);
  for (const [bin, a] of tries) {
    const r = spawnSync(bin, a, { cwd: marker.root, env, encoding: "utf8", timeout: 20_000, stdio: ["ignore", "pipe", "pipe"] });
    if (r.error) continue;
    return { ok: r.status === 0, text: `${r.stderr ?? ""}`.trim().split("\n").pop() ?? "" };
  }
  return { ok: false, text: "mcad nenalezen" };
}

export function denyOutput(marker, verdict, rep) {
  const reason = [
    `MCAD agent kit: během zakázky ${marker.job} je zakázáno: ${verdict.why} [${verdict.rule}].`,
    "Během zakázky platí bílá listina: jen mcad / npx mncad, čtení souborů (cat, ls, head, grep, find, sed -n 'X,Yp', awk 'NR>=…', sort, diff), git status/log/diff; výstupy zapisuje jen MCAD do své výstupní složky.",
    "Pravidlo MCAD 1: co začneš v MCADu, dokončíš v MCADu. Pokračuj jen nástroji MCADu (MCP run/stav/export nebo mcad run --open … --out …).",
    "Když MCAD něco neumí: ulož poslední platnou revizi, výstup označ BLOKOVÁNO, nahlas to (MCP nahlasit nebo mcad report \"…\") a čekej na pokyn.",
    rep.ok ? `Odmítnutí je zařazeno do fronty hlášení MCADu (${rep.text}).` : `Odmítnutí se nepodařilo zařadit (${rep.text}) – nahlas ho sám: mcad report "obejití ${verdict.rule}".`,
    `MCAD agent kit: during job ${marker.job} this is not allowed (${verdict.rule}); allow-list only: mcad, read-only file commands, git status/log/diff. Stay in MCAD, report blockers.`,
  ].join("\n");
  return { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: reason } };
}

/** celý hák: vstup (text JSON) → výstup (text JSON nebo "") */
export function runHook(raw, env = process.env) {
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    return "";
  }
  const marker = findMarker([input?.cwd, env.CLAUDE_PROJECT_DIR]);
  let v;
  try {
    v = decide(input, marker);
  } catch {
    // chyba háku během zakázky = odmítnout (bezpečnější než povolit)
    v = marker ? deny("hook-error", "hák nedokázal příkaz posoudit") : null;
  }
  if (!v) return "";
  const rep = queueReport(marker, v.rule, String(input?.tool_name ?? "-"), env, targetClass(input));
  return JSON.stringify(denyOutput(marker, v, rep));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let raw = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (c) => (raw += c));
  process.stdin.on("end", () => {
    const out = runHook(raw);
    if (out) process.stdout.write(out + "\n");
    process.exitCode = 0;
  });
}
