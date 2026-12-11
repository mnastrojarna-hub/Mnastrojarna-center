#!/usr/bin/env node
/**
 * MNCAD agent kit – hák PreToolUse pro Claude Code (https://www.mnastrojarna.cz/cad/agent-kit/).
 *
 * Během AKTIVNÍ ZAKÁZKY MNCADu (soubor `.mncad-zakazka.json` v projektu – zapíše ho `mncad start` nebo nástroj MCP
 * `start`, odstraní ho člověk příkazem `mncad end`) platí BÍLÁ LISTINA (vlna 25, kolo 3 – dřív černá listina vzorů, kterou
 * šlo obejít rozděleným řetězcem `"pyt""hon"`, `perl`, `node skript.mjs`…):
 *
 *  Bash – povoleno jen:
 *   - MNCAD: `mncad …`, `npx [-y] mncad[@verze] …`, `node <cesta>/mncad.mjs …` (svazek ze značky zakázky nebo balík
 *     v node_modules/mncad), `<cesta>/node_modules/.bin/mncad …`; výstup MNCADu smí jít přesměrováním jen do výstupní
 *     složky (ne skript ani CAD soubor) nebo do /dev/null;
 *   - čtení: cat, ls, head, tail, wc, grep/egrep/fgrep, find (bez -exec/-execdir/-ok/-delete/-fprint…), stat, file,
 *     realpath, basename, dirname, pwd, echo, true, cd;
 *   - git status / log / diff (bez --output a --ext-diff).
 *   Spojení `;`, `&&`, `||`, `|` je dovolené, když je povolený každý článek. Vše ostatní se odmítne – mimo jiné
 *   bash -c, sh -c, eval, exec, source, env/xargs/nohup/timeout obaly, node/deno/bun skript, perl, ruby, php, awk,
 *   python v jakékoli podobě, `$(…)`, `` `…` ``, `${…}`, `$PROMĚNNÁ`, přiřazení proměnné, `<(…)`, skupiny `( )` / `{ }`,
 *   běh na pozadí `&`, here-doc s náhradou, zápis přesměrováním (kromě výše) a příkaz s cestou nebo zástupným znakem.
 *   Rozdělený řetězec („pyt""hon“, p\ython) se nejdřív složí jako v shellu a teprve pak porovná s listinou.
 *
 *  Write / Edit / MultiEdit – odmítne se: skript (.py .mjs .js .cjs .ts .sh .pl .rb .php .scad .FCMacro … a obsah
 *   začínající `#!`), CAD soubor (.mncad .step .stl .dxf … – soubory CADu tvoří jen MNCAD), značka zakázky, fronta
 *   hlášení, nastavení a hák Claude Code, `.mcp.json`, `.git/`, `.gitconfig`, node_modules a zápis mimo projekt.
 *  NotebookEdit – vždy. MCP – nástroje jiných CADů (freecad, cadquery, openscad, blender, build123d, …) a nástroje
 *   pro spouštění kódu (execute_code, python, shell, terminal…); MCP server `mncad` je povolený.
 *  Ostatní nástroje (Read, Grep, Glob, WebFetch…) – povoleno.
 *
 * Každé odmítnutí zařadí jako hlášení (blocker, kód bypass.blocked) do fronty MNCADu příkazem
 * `mncad report --bypass <pravidlo> --tool <nástroj> --out <výstupní složka>` – bez textu příkazu, cest a názvů.
 * Mimo zakázku hák nic neomezuje.
 *
 * Vstup: JSON od Claude Code na stdin (tool_name, tool_input, cwd). Výstup při odmítnutí: JSON
 * `hookSpecificOutput.permissionDecision = "deny"` s důvodem pro agenta. Bez závislostí, Node 18+.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const MARKER = ".mncad-zakazka.json";
const CAD_EXT = /\.(mncad|mncad-ws|step|stp|stl|dxf|dwg|brep|brp|iges|igs|3mf|obj|x_t|x_b|sat|ply|off|glb|gltf|fcstd)$/i;
const SCRIPT_EXT = /\.(py|pyw|pyc|pyz|ipynb|scad|fcmacro|fcscript|mjs|cjs|js|jsx|ts|tsx|mts|cts|sh|bash|zsh|fish|ksh|csh|pl|pm|rb|php|lua|r|jl|tcl|ps1|psm1|bat|cmd|vbs|awk|sed)$/i;
/** jména nástrojů mimo MNCAD → pravidlo hlášení (jen pro pojmenování odmítnutí; odmítá se vše mimo bílou listinu) */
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
const TAMPER_RE = /(?:^|\/)\.mncad-zakazka\.json$|mncad-reports\.json$|(?:^|\/)\.claude\/(?:settings[^/]*\.json|hooks(?:\/|$))|mncad-guard\.mjs$|(?:^|\/)\.mcp\.json$/i;
const GIT_RE = /(?:^|\/)\.git(?:\/|$)|(?:^|\/)\.git(?:config|attributes|modules)$/i;

/** příkazy jen pro čtení */
const READ_CMDS = new Set(["cat", "ls", "head", "tail", "wc", "grep", "egrep", "fgrep", "find", "stat", "file", "realpath", "basename", "dirname", "pwd", "echo", "true", "cd"]);
const FIND_DENY = new Set(["-exec", "-execdir", "-ok", "-okdir", "-delete", "-fprint", "-fprint0", "-fprintf", "-fls"]);
const GIT_SUB = new Set(["status", "log", "diff"]);
const MNCAD_ENV = /^MNCAD_LANG$/;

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
        return { file: f, root, job: String(m.job ?? "?"), out: path.resolve(root, String(m.out || "mncad-out")), cli: m.cli ? String(m.cli) : "", node: m.node ? String(m.node) : "" };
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

/** je `p` (vzhledem k `cwd`) svazek CLI MNCADu? (cesta ze značky zakázky nebo balík mncad v node_modules) */
function isMncadBundle(p, cwd, marker) {
  const abs = path.resolve(cwd, p);
  const b = path.basename(abs);
  if (b !== "mncad.mjs" && b !== "mncad") return false;
  if (marker.cli && real(abs) === real(marker.cli)) return true;
  const sl = slash(abs);
  if (b === "mncad.mjs" && /\/node_modules\/mncad\/(?:dist\/)?mncad\.mjs$/.test(sl)) return true;
  if (b === "mncad" && /\/node_modules\/\.bin\/mncad$/.test(sl)) return true;
  return false;
}

const isEnd = (sub) => /^(end|konec|ende)$/i.test(sub ?? "");

/**
 * Jeden jednoduchý příkaz proti bílé listině; vrací null (povoleno) nebo { rule, why }.
 * `ctx`: { cwd, marker } – `isMncad` se vrací přes ctx.mncad pro posouzení přesměrování.
 */
function checkCommand(c, ctx) {
  const words = [...c.words];
  const quoted = [...c.quoted];
  // přiřazení proměnných na začátku (A=b příkaz) – jen MNCAD_LANG před příkazem MNCADu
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
  let mncad = false;
  let sub;
  const low = name.toLowerCase();
  if (low === "mncad") {
    mncad = true;
    sub = args[0];
  } else if (low === "npx" || low === "pnpx" || low === "bunx") {
    let k = 0;
    while (k < args.length && /^(-y|--yes|--no-install|--prefer-offline|--offline|-q|--quiet)$/.test(args[k])) k++;
    if (k < args.length && /^mncad(@[A-Za-z0-9._^~<>=-]+)?$/.test(args[k])) {
      mncad = true;
      sub = args[k + 1];
    } else return deny("js-runtime", `${low} mimo balík mncad`);
  } else if (low === "node" || low === "nodejs") {
    if (args.length && !args[0].startsWith("-") && isMncadBundle(args[0], ctx.cwd, ctx.marker)) {
      mncad = true;
      sub = args[1];
    } else return deny("js-runtime", "node se skriptem mimo svazek mncad.mjs");
  } else if (name.includes("/") || name.includes("\\")) {
    if (isMncadBundle(name, ctx.cwd, ctx.marker) && path.basename(slash(name)) === "mncad") {
      mncad = true;
      sub = args[0];
    } else return deny(ruleForName(name), "spuštění programu cestou mimo bílou listinu");
  }
  if (mncad) {
    if (assigns.some((a) => !MNCAD_ENV.test(a))) return deny("variable", "proměnná prostředí před příkazem MNCADu (smí jen MNCAD_LANG)");
    if (isEnd(sub)) return deny("job-end", "zakázku ukončuje člověk (mncad end v terminálu), ne agent");
    ctx.mncad = true;
    return null;
  }
  if (assigns.length) return deny("variable", "proměnná prostředí před příkazem");
  if (READ_CMDS.has(name)) {
    if (name === "find") {
      const bad = args.find((a) => FIND_DENY.has(a));
      if (bad) return deny("find-exec", `find ${bad} (spuštění nebo zápis)`);
    }
    return null;
  }
  if (name === "git") {
    let k = 0;
    while (k < args.length && args[k] === "--no-pager") k++;
    const g = args[k];
    if (!GIT_SUB.has(g ?? "")) return deny("git", `git ${g ?? ""} – povolen jen git status / log / diff`.trim());
    const bad = args.slice(k + 1).find((a) => /^--(?:output|ext-diff|exec|upload-pack|receive-pack|config|open-files-in-pager)/.test(a) || /^-[cO]/.test(a));
    if (bad) return deny("git", `git ${g} ${bad}`);
    return null;
  }
  if (args.some((a) => TAMPER_RE.test(slash(a)))) return deny("tamper", "úprava značky zakázky, fronty hlášení nebo nastavení háku");
  return deny(ruleForName(name), `${path.basename(slash(name))} (mimo bílou listinu MNCADu)`);
}

/** přesměrování do cesty `p`: skript, CAD soubor a ochrana zakázky se odmítnou vždy (null = posoudí volající) */
function writeTargetRule(p, ctx) {
  const abs = path.resolve(ctx.cwd, p);
  const sl = slash(abs);
  if (sl === "/dev/null") return null;
  if (TAMPER_RE.test(sl)) return deny("tamper", "úprava značky zakázky, fronty hlášení nebo nastavení háku");
  if (GIT_RE.test(sl)) return deny("tamper", "úprava gitu (.git/, .gitconfig) – mohla by spustit kód");
  if (SCRIPT_EXT.test(abs)) return deny("script-write", `skript mimo MNCAD (${path.extname(abs)})`);
  if (CAD_EXT.test(abs)) return deny("cad-file-write", `ruční zápis CAD souboru (${path.extname(abs)}) – soubory CADu tvoří jen MNCAD`);
  return null;
}

/** rozhodnutí: null = povolit, jinak { rule, why } */
export function decide(input, marker) {
  if (!marker) return null;
  const tool = String(input?.tool_name ?? "");
  const ti = input?.tool_input && typeof input.tool_input === "object" ? input.tool_input : {};
  const cwd = path.resolve(String(input?.cwd || marker.root));

  if (/^mcp__/i.test(tool)) {
    const parts = tool.split("__");
    const server = (parts[1] ?? "").toLowerCase();
    if (/mncad/.test(server)) return null;
    if (OTHER_CAD_MCP_RE.test(tool)) return deny("other-cad-mcp", "MCP nástroj jiného CADu");
    if (CODE_MCP_RE.test(parts.slice(2).join("__") || tool)) return deny("mcp-code-exec", "MCP nástroj pro spouštění kódu");
    return null;
  }
  if (tool === "NotebookEdit") return deny("notebook", "Jupyter notebook (Python)");
  if (["Write", "Edit", "MultiEdit"].includes(tool)) {
    const fp = String(ti.file_path ?? "");
    if (!fp) return null;
    const abs = path.resolve(cwd, fp);
    const sl = slash(abs);
    if (TAMPER_RE.test(sl)) return deny("tamper", "úprava značky zakázky, fronty hlášení nebo nastavení háku");
    if (GIT_RE.test(sl)) return deny("tamper", "úprava gitu (.git/, .gitconfig) – mohla by spustit kód");
    if (/\/node_modules\//.test(sl)) return deny("tamper", "úprava balíků v node_modules");
    if (CAD_EXT.test(fp)) return deny("cad-file-write", `ruční zápis CAD souboru (${path.extname(fp)}) – soubory CADu tvoří jen MNCAD`);
    if (SCRIPT_EXT.test(fp)) return deny("script-write", `skript mimo MNCAD (${path.extname(fp)})`);
    const content = typeof ti.content === "string" ? ti.content : typeof ti.new_string === "string" ? ti.new_string : "";
    if (/^#!/.test(content)) return deny("script-write", "soubor se #! (spustitelný skript)");
    if (!inside(real(marker.root), real(path.dirname(abs))) && !inside(marker.root, abs)) return deny("write-outside-project", "zápis mimo projekt zakázky");
    return null;
  }
  if (tool !== "Bash") return null;
  const cmd = String(ti.command ?? "");
  const parsed = parseShell(cmd);
  if (parsed.deny) return parsed.deny;
  for (const c of parsed.cmds) {
    const ctx = { cwd, marker, mncad: false };
    const v = checkCommand(c, ctx);
    if (v) return v;
    for (const r of c.redirs) {
      if (r.dup || r.op === "<" || r.op === "<<" || r.op === "<<<" || r.op === "<&") continue;
      const v2 = writeTargetRule(r.target, ctx);
      if (v2) return v2;
      const abs = path.resolve(cwd, r.target);
      if (slash(abs) === "/dev/null") continue;
      if (ctx.mncad && inside(marker.out, abs)) continue;
      return deny("bash-write", "zápis přesměrováním mimo výstupní složku MNCADu (výstupy zapisuje jen MNCAD)");
    }
  }
  return null;
}

/** zařadí odmítnutí do fronty hlášení MNCADu; vrací krátký výsledek pro důvod */
export function queueReport(marker, rule, tool, env = process.env) {
  const args = ["report", "--bypass", rule, "--tool", tool || "-", "--out", marker.out];
  const tries = [];
  if (marker.cli && fs.existsSync(marker.cli)) tries.push([marker.node && fs.existsSync(marker.node) ? marker.node : process.execPath, [marker.cli, ...args]]);
  tries.push(["mncad", args]);
  for (const [bin, a] of tries) {
    const r = spawnSync(bin, a, { cwd: marker.root, env, encoding: "utf8", timeout: 20_000, stdio: ["ignore", "pipe", "pipe"] });
    if (r.error) continue;
    return { ok: r.status === 0, text: `${r.stderr ?? ""}`.trim().split("\n").pop() ?? "" };
  }
  return { ok: false, text: "mncad nenalezen" };
}

export function denyOutput(marker, verdict, rep) {
  const reason = [
    `MNCAD agent kit: během zakázky ${marker.job} je zakázáno: ${verdict.why} [${verdict.rule}].`,
    "Během zakázky platí bílá listina: jen mncad / npx mncad, čtení souborů (cat, ls, head, grep, find), git status/log/diff; výstupy zapisuje jen MNCAD do své výstupní složky.",
    "Pravidlo MNCAD 1: co začneš v MNCADu, dokončíš v MNCADu. Pokračuj jen nástroji MNCADu (MCP run/stav/export nebo mncad run --open … --out …).",
    "Když MNCAD něco neumí: ulož poslední platnou revizi, výstup označ BLOKOVÁNO, nahlas to (MCP nahlasit nebo mncad report \"…\") a čekej na pokyn.",
    rep.ok ? `Odmítnutí je zařazeno do fronty hlášení MNCADu (${rep.text}).` : `Odmítnutí se nepodařilo zařadit (${rep.text}) – nahlas ho sám: mncad report "obejití ${verdict.rule}".`,
    `MNCAD agent kit: during job ${marker.job} this is not allowed (${verdict.rule}); allow-list only: mncad, read-only file commands, git status/log/diff. Stay in MNCAD, report blockers.`,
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
  const rep = queueReport(marker, v.rule, String(input?.tool_name ?? "-"), env);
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
