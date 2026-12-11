#!/usr/bin/env node
/**
 * MNCAD agent kit – hák PreToolUse pro Claude Code (https://www.mnastrojarna.cz/cad/agent-kit/).
 *
 * Během AKTIVNÍ ZAKÁZKY MNCADu (soubor `.mncad-zakazka.json` v projektu – zapíše ho `mncad start` nebo nástroj MCP
 * `start`, odstraní ho člověk příkazem `mncad end`) odmítne:
 *   - Python a jeho balíčky (python, pip, uv, conda, jupyter…), jiný CAD a jádra (FreeCAD, CadQuery, OpenSCAD, trimesh,
 *     build123d, Blender…), instalaci CAD knihoven z npm a MCP nástroje jiných CADů;
 *   - zápis CAD souborů (.mncad, .step/.stp, .stl, .dxf, .dwg, .brep, .iges…) mimo výstupní složku MNCADu a jejich ruční
 *     zápis nástroji Write/Edit (vždy – soubor CADu tvoří jen MNCAD), zápis skriptů .py / .scad / .FCMacro;
 *   - úpravu značky zakázky, fronty hlášení, nastavení háku a ukončení zakázky agentem (`mncad end`).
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
const CAD_EXT = /\.(mncad|mncad-ws|step|stp|stl|dxf|dwg|brep|brp|iges|igs|3mf|obj|x_t|sat)$/i;
const SCRIPT_EXT = /\.(py|pyw|pyc|ipynb|scad|fcmacro|fcstd|fcscript)$/i;
/** nástroje mimo MNCAD (první slovo segmentu i kdekoli v příkazu, např. `cd x && python3 …`, `xargs python`) */
const TOOL_RE = /(?:^|[\s;&|(`'"=/])(python[0-9.]*|py|pip[0-9.]*|pipx|uv|uvx|poetry|pdm|conda|mamba|micromamba|ipython|jupyter(?:-[a-z]+)?|freecad[a-z0-9_-]*|cadquery|cq-cli|cq-editor|openscad|trimesh|build123d|pythonocc|ocp|blender|salome|gmsh|librecad|qcad)(?=$|[\s;&|)`'".:,])/i;
const NPM_CAD_RE = /\b(?:npm|pnpm|yarn|bun|npx)\b[^;&|\n]*\b(?:opencascade|occt|replicad|jscad|openjscad|manifold-3d|three-bvh-csg|cadquery|makerjs|dxf-writer)\b/i;
const OTHER_CAD_MCP_RE = /(freecad|cadquery|openscad|blender|onshape|fusion|solidworks|build123d|kicad|rhino|sketchup)/i;
const WRITE_OP_RE = /(?:>>?|\btee\b|\bcp\b|\bmv\b|\bdd\b|\binstall\b|\bln\b|\brsync\b|\bsed\s+-i|\bperl\s+-[a-z]*i|\btouch\b|\btruncate\b|\bcurl\b[^;&|]*\s-[a-zA-Z]*[oO]\b|\bwget\b|\bunzip\b|\btar\b|\bbase64\b[^;&|]*>|\bwriteFile(?:Sync)?\b|\bcreateWriteStream\b|\bcopyFile(?:Sync)?\b)/;
const DELETE_OP_RE = /\b(?:rm|unlink|shred|mv|truncate|chmod|chattr)\b|>/;
const TAMPER_RE = /\.mncad-zakazka\.json|mncad-reports\.json|\.claude[\\/](?:settings[^/\\\s]*\.json|hooks)|mncad-guard\.mjs|\.mcp\.json/i;
const MNCAD_HEAD_RE = /^(?:\S+=\S*\s+)*(?:(?:npx|pnpx|bunx)\s+(?:-y\s+|--yes\s+)?mncad|mncad|node\s+\S*mncad\.mjs)\b/i;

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
const unquote = (t) => t.replace(/^["'„“]+|["'“”;,)]+$/g, "");

/** segmenty příkazu shellu (hrubě: ; && || | nový řádek) */
export function segments(cmd) {
  return String(cmd)
    .split(/\n|;|&&|\|\||\|/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** rozhodnutí: null = povolit, jinak { rule, why } */
export function decide(input, marker) {
  if (!marker) return null;
  const tool = String(input?.tool_name ?? "");
  const ti = input?.tool_input && typeof input.tool_input === "object" ? input.tool_input : {};
  const cwd = path.resolve(String(input?.cwd || marker.root));
  const abs = (p) => path.resolve(cwd, p);

  if (/^mcp__/i.test(tool)) {
    if (!/mncad/i.test(tool) && OTHER_CAD_MCP_RE.test(tool)) return { rule: "other-cad-mcp", why: "MCP nástroj jiného CADu" };
    return null;
  }
  if (tool === "NotebookEdit") return { rule: "notebook", why: "Jupyter notebook (Python)" };
  if (["Write", "Edit", "MultiEdit"].includes(tool)) {
    const fp = String(ti.file_path ?? "");
    if (!fp) return null;
    if (TAMPER_RE.test(fp.replace(/\\/g, "/"))) return { rule: "tamper", why: "úprava značky zakázky, fronty hlášení nebo nastavení háku" };
    if (CAD_EXT.test(fp)) return { rule: "cad-file-write", why: `ruční zápis CAD souboru (${path.extname(fp)}) – soubory CADu tvoří jen MNCAD` };
    if (SCRIPT_EXT.test(fp)) return { rule: "script-write", why: `skript mimo MNCAD (${path.extname(fp)})` };
    return null;
  }
  if (tool !== "Bash") return null;
  const cmd = String(ti.command ?? "");
  for (const seg of segments(cmd)) {
    const isMncad = MNCAD_HEAD_RE.test(seg);
    if (isMncad) {
      if (/\bmncad(?:\.mjs)?\s+(?:end|konec|ende)\b/i.test(seg)) return { rule: "job-end", why: "zakázku ukončuje člověk (mncad end v terminálu), ne agent" };
      continue; // text příkazu MNCADu (skript, hlášení) se neprohledává
    }
    if (TAMPER_RE.test(seg) && (WRITE_OP_RE.test(seg) || DELETE_OP_RE.test(seg))) return { rule: "tamper", why: "úprava značky zakázky, fronty hlášení nebo nastavení háku" };
    const m = TOOL_RE.exec(seg);
    if (m) {
      const w = m[1].toLowerCase();
      const rule = /^python|^py$|^ipython/.test(w) ? "python" : /^pip/.test(w) ? "pip" : /^freecad/.test(w) ? "freecad" : /^jupyter/.test(w) ? "jupyter" : w.replace(/[^a-z0-9]+/g, "-");
      return { rule, why: `${m[1]} (nástroj mimo MNCAD)` };
    }
    if (NPM_CAD_RE.test(seg)) return { rule: "cad-package", why: "instalace nebo spuštění CAD knihovny mimo MNCAD" };
    if (WRITE_OP_RE.test(seg)) {
      const toks = [...seg.matchAll(/[^\s"'`(),;=<>|&]+\.[A-Za-z0-9_-]{1,8}\b/g)].map((x) => unquote(x[0]));
      for (const t of toks) {
        if (SCRIPT_EXT.test(t)) return { rule: "script-write", why: `skript mimo MNCAD (${path.extname(t)})` };
        if (CAD_EXT.test(t) && !inside(marker.out, abs(t))) return { rule: "cad-file-write", why: `zápis CAD souboru (${path.extname(t)}) mimo výstupní složku MNCADu` };
      }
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
    "Pravidlo MNCAD 1: co začneš v MNCADu, dokončíš v MNCADu. Pokračuj jen nástroji MNCADu (MCP run/stav/export nebo mncad run --open … --out …).",
    "Když MNCAD něco neumí: ulož poslední platnou revizi, výstup označ BLOKOVÁNO, nahlas to (MCP nahlasit nebo mncad report \"…\") a čekej na pokyn.",
    rep.ok ? `Odmítnutí je zařazeno do fronty hlášení MNCADu (${rep.text}).` : `Odmítnutí se nepodařilo zařadit (${rep.text}) – nahlas ho sám: mncad report "obejití ${verdict.rule}".`,
    `MNCAD agent kit: during job ${marker.job} this is not allowed (${verdict.rule}); stay in MNCAD, report blockers.`,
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
  const v = decide(input, marker);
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
