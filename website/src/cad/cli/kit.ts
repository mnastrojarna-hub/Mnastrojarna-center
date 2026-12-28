/**
 * `mcad kit [install] [claude|codex|gemini|all] [--dir DIR] [--force]` (vlna 25, kit – plán kap. 4a.4 a 4c.1): nainstaluje MCAD agent kit
 * do projektu jedním příkazem. Zdroj je složka `agent-kit/` vedle svazku (balík npm) nebo `public/cad/agent-kit/`
 * repozitáře (vývoj). Stejné soubory jsou ke stažení na webu: https://www.mnastrojarna.cz/cad/agent-kit/README.md.
 *
 * claude: `.claude/skills/mcad/SKILL.md`, `.claude/hooks/mcad-guard.mjs` (PreToolUse) a `mcad-stop.mjs` (Stop – kontrola
 *         odpovědi, kolo 9), háky v `.claude/settings.json` (doplní se do
 *         existujícího nastavení), server `mcad` v `.mcp.json`;
 * codex:  blok pravidel do `AGENTS.md` (mezi značkami MCAD-KIT, opakovaná instalace ho nahradí), profil `mcad-codex.toml`,
 *         vlna 26 (PL26-03): server `mcad` v `.codex/config.toml` projektu a dovednost v `.agents/skills/mcad`;
 * gemini: (PL26-04) blok pravidel v `GEMINI.md`, server a příkazy v `.gemini/` (Gemini CLI), server a dovednost v `.agents/` (Antigravity).
 * Na konci se vypíše kontrola: co hostitel načte a čím to ověřit.
 * Existující jiný soubor se bez `--force` nepřepíše (vypíše se „ponecháno“).
 */
import fs from "node:fs";
import path from "node:path";
import { tr } from "../i18n";
import { UsageError, type KitArgs } from "./args";
import type { Io } from "./main";
import { entryDir } from "./main";
import { noteBug } from "../w28hlaseni/quiet";

/** složka kitu: vedle svazku (npm), jinak public/cad/agent-kit nad svazkem (repozitář) */
export function kitDir(entry: string): string | null {
  const ok = (d: string) => fs.existsSync(path.join(d, "claude", "hooks", "mcad-guard.mjs"));
  const own = path.join(entryDir(entry), "agent-kit");
  if (ok(own)) return own;
  for (let d = entryDir(entry), i = 0; i < 10; i++, d = path.dirname(d)) {
    const c = path.join(d, "public", "cad", "agent-kit");
    if (ok(c)) return c;
    const w = path.join(d, "website", "public", "cad", "agent-kit");
    if (ok(w)) return w;
  }
  return null;
}

type Step = { file: string; state: "nový" | "aktualizován" | "beze změny" | "ponechán" | "doplněn" };

function copy(src: string, dst: string, force: boolean): Step["state"] {
  const data = fs.readFileSync(src);
  if (fs.existsSync(dst)) {
    if (Buffer.compare(fs.readFileSync(dst), data) === 0) return "beze změny";
    if (!force) return "ponechán";
    fs.writeFileSync(dst, data, { mode: fs.statSync(src).mode });
    return "aktualizován";
  }
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.writeFileSync(dst, data, { mode: fs.statSync(src).mode });
  return "nový";
}

function readJson(file: string): Record<string, unknown> | null {
  if (!fs.existsSync(file)) return null;
  try {
    const v = JSON.parse(fs.readFileSync(file, "utf8")) as unknown;
    if (v && typeof v === "object" && !Array.isArray(v)) return v as Record<string, unknown>;
  } catch (bug0) {
    noteBug(bug0, "kit.readJson");
    /* níže */
  }
  throw new UsageError(tr("mcad kit: „{0}“ není platný objekt JSON – opravte ho, nebo ho přejmenujte a spusťte znovu", file));
}

const writeJson = (file: string, v: unknown) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(v, null, 2) + "\n");
};

/** háky kitu do nastavení Claude Code (existující háky zůstanou): PreToolUse mcad-guard, Stop mcad-stop (kolo 9, r24m) */
export function mergeSettings(cur: Record<string, unknown> | null, kit: Record<string, unknown>): { value: Record<string, unknown>; changed: boolean } {
  const v: Record<string, unknown> = cur ? JSON.parse(JSON.stringify(cur)) : {};
  const hooks = (v.hooks && typeof v.hooks === "object" ? v.hooks : (v.hooks = {})) as Record<string, unknown>;
  const kitHooks = (kit.hooks ?? {}) as Record<string, unknown>;
  let changed = false;
  for (const [ev, mark] of [
    ["PreToolUse", "mcad-guard.mjs"],
    ["Stop", "mcad-stop.mjs"],
  ] as const) {
    const ours = Array.isArray(kitHooks[ev]) ? (kitHooks[ev] as unknown[])[0] : undefined;
    if (ours === undefined) continue;
    const list = (Array.isArray(hooks[ev]) ? hooks[ev] : (hooks[ev] = [])) as unknown[];
    const old = `mn${mark.slice(1)}`; // hák ze starého jména programu (mncad-…) by hlídal zakázku podruhé
    const kept = list.filter((x) => !JSON.stringify(x).includes(old));
    if (kept.length < list.length) {
      hooks[ev] = kept;
      changed = true;
    }
    const cur = hooks[ev] as unknown[];
    if (JSON.stringify(cur).includes(mark)) continue;
    cur.push(ours);
    changed = true;
  }
  return { value: v, changed };
}

/** server mcad do `.mcp.json` */
export function mergeMcp(cur: Record<string, unknown> | null, kit: Record<string, unknown>, force: boolean): { value: Record<string, unknown>; changed: boolean } {
  const v: Record<string, unknown> = cur ? JSON.parse(JSON.stringify(cur)) : {};
  const servers = (v.mcpServers && typeof v.mcpServers === "object" ? v.mcpServers : (v.mcpServers = {})) as Record<string, unknown>;
  const ours = (kit.mcpServers as Record<string, unknown>).mcad;
  const hadOld = "mncad" in servers; // server pod starým jménem
  if (servers.mcad && !hadOld && !force) return { value: v, changed: false };
  delete servers.mncad;
  if (!hadOld && JSON.stringify(servers.mcad) === JSON.stringify(ours)) return { value: v, changed: false };
  servers.mcad = ours;
  return { value: v, changed: true };
}

const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

/** server mcad do `.codex/config.toml` projektu; existující záznam zůstává */
export function mergeCodexToml(cur: string | null, kit: string): string {
  if (cur && /^\s*\[mcp_servers\.(?:mcad|"mcad")\]/m.test(cur)) return cur;
  const block = kit.slice(kit.indexOf("[mcp_servers.mcad]")).trim() + "\n";
  return cur?.trim() ? cur.replace(/\n*$/, "\n\n") + block : block;
}

/** kontrola po instalaci: Node, server v konfiguraci hostitele, čím to ověřit v hostiteli */
function checkLines(target: KitArgs["target"], dir: string): string[] {
  const has = (f: string) => {
    try {
      return /\bmcad\b/.test(fs.readFileSync(path.join(dir, f), "utf8"));
    } catch (bug0) {
      noteBug(bug0, "kit.has");
      return false;
    }
  };
  const major = Number(process.versions.node.split(".")[0]);
  const l = [tr("Kontrola:"), `  ${major >= 22 ? "✓" : "✗"} ${tr("Node {0} (potřeba 22 a novější)", process.versions.node)}`];
  const host = (name: string, file: string, how: string) => l.push(`  ${has(file) ? "✓" : "✗"} ${name}: ${tr("server mcad v {0}", file)} – ${how}`);
  if (target === "claude" || target === "all") host("Claude Code", ".mcp.json", tr("spusť claude v této složce, potvrď server a zadej /mcad-start"));
  if (target === "codex" || target === "all") host("Codex", ".codex/config.toml", tr("složku označ jako důvěryhodnou a ověř příkazem codex mcp list"));
  if (target === "gemini" || target === "all") {
    host("Gemini CLI", ".gemini/settings.json", tr("ověř příkazem /mcp, začni /mcad-start"));
    host("Antigravity CLI", ".agents/mcp_config.json", tr("ověř příkazem /mcp"));
  }
  return l;
}

const BEGIN = "<!-- MCAD-KIT:BEGIN";
const END = "<!-- MCAD-KIT:END -->";

/** blok MCAD-KIT do AGENTS.md (nahradí předchozí blok kitu) */
export function mergeAgentsMd(cur: string | null, block: string): string {
  const b = block.trim() + "\n";
  if (!cur) return b;
  const [i, j] = [BEGIN, END].map((x) => cur.search(new RegExp(x.replace("MCAD", "MN?CAD"))));
  if (i >= 0 && j > i) return cur.slice(0, i) + b.trimEnd() + cur.slice(cur.indexOf("-->", j) + 3);
  return cur.replace(/\n*$/, "\n\n") + b;
}

export function installKit(a: KitArgs, io: Io): string {
  const src = kitDir(io.entry);
  if (!src) throw new UsageError(tr("mcad kit: složka agent-kit nenalezena vedle mcad.mjs – stáhněte ji z https://www.mnastrojarna.cz/cad/agent-kit/README.md"));
  const dir = path.resolve(io.cwd, a.dir);
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) throw new UsageError(tr("mcad kit: složka „{0}“ neexistuje", a.dir));
  const steps: Step[] = [];
  const rel = (p: string) => path.relative(dir, p) || p;
  if (a.target === "claude" || a.target === "all") {
    const c = path.join(src, "claude");
    for (const [from, to] of [
      ["skills/mcad/SKILL.md", ".claude/skills/mcad/SKILL.md"],
      ["hooks/mcad-guard.mjs", ".claude/hooks/mcad-guard.mjs"],
      ["hooks/mcad-stop.mjs", ".claude/hooks/mcad-stop.mjs"], // vlna 25 kolo 9 (r24m): povinná kontrola odpovědi
      ["commands/mcad-start.md", ".claude/commands/mcad-start.md"],
      ["commands/mcad-predat.md", ".claude/commands/mcad-predat.md"],
    ]) {
      const dst = path.join(dir, to);
      steps.push({ file: rel(dst), state: copy(path.join(c, from), dst, a.force) });
    }
    const sFile = path.join(dir, ".claude", "settings.json");
    const s = mergeSettings(readJson(sFile), JSON.parse(fs.readFileSync(path.join(c, "settings.json"), "utf8")) as Record<string, unknown>);
    const existed = fs.existsSync(sFile);
    if (s.changed) writeJson(sFile, s.value);
    steps.push({ file: rel(sFile), state: !s.changed ? "beze změny" : existed ? "doplněn" : "nový" });
    const mFile = path.join(dir, ".mcp.json");
    const mExisted = fs.existsSync(mFile);
    const m = mergeMcp(readJson(mFile), JSON.parse(fs.readFileSync(path.join(c, "mcp.json"), "utf8")) as Record<string, unknown>, a.force);
    if (m.changed) writeJson(mFile, m.value);
    steps.push({ file: rel(mFile), state: !m.changed ? (mExisted ? "beze změny" : "nový") : mExisted ? "doplněn" : "nový" });
  }
  if (a.target === "codex" || a.target === "all") {
    const agents = path.join(dir, "AGENTS.md");
    const before = fs.existsSync(agents) ? fs.readFileSync(agents, "utf8") : null;
    const after = mergeAgentsMd(before, fs.readFileSync(path.join(src, "codex", "AGENTS-mcad.md"), "utf8"));
    if (after !== before) fs.writeFileSync(agents, after);
    steps.push({ file: rel(agents), state: before === null ? "nový" : after === before ? "beze změny" : "doplněn" });
    const prof = path.join(dir, "mcad-codex.toml");
    steps.push({ file: rel(prof), state: copy(path.join(src, "codex", "config.toml"), prof, a.force) });
    const conf = path.join(dir, ".codex", "config.toml");
    const cur = fs.existsSync(conf) ? fs.readFileSync(conf, "utf8") : null;
    const next = mergeCodexToml(cur, fs.readFileSync(path.join(src, "codex", "config.toml"), "utf8"));
    if (next !== cur) write(conf, next);
    steps.push({ file: rel(conf), state: next === cur ? "beze změny" : cur === null ? "nový" : "doplněn" });
  }
  if (a.target === "gemini" || a.target === "all") {
    const g = path.join(src, "gemini");
    const md = path.join(dir, "GEMINI.md");
    const before = fs.existsSync(md) ? fs.readFileSync(md, "utf8") : null;
    const after = mergeAgentsMd(before, fs.readFileSync(path.join(g, "GEMINI.md"), "utf8"));
    if (after !== before) fs.writeFileSync(md, after);
    steps.push({ file: rel(md), state: before === null ? "nový" : after === before ? "beze změny" : "doplněn" });
    const kit = JSON.parse(fs.readFileSync(path.join(g, "gemini-extension.json"), "utf8")) as Record<string, unknown>;
    // .gemini/settings.json čte Gemini CLI, .agents/mcp_config.json její nástupce Antigravity CLI
    for (const f of [path.join(dir, ".gemini", "settings.json"), path.join(dir, ".agents", "mcp_config.json")]) {
      const had = fs.existsSync(f);
      const m = mergeMcp(readJson(f), kit, a.force);
      if (m.changed) writeJson(f, m.value);
      steps.push({ file: rel(f), state: !m.changed ? "beze změny" : had ? "doplněn" : "nový" });
    }
    for (const c of ["mcad-start.toml", "mcad-predat.toml"]) steps.push({ file: rel(path.join(dir, ".gemini", "commands", c)), state: copy(path.join(g, "commands", c), path.join(dir, ".gemini", "commands", c), a.force) });
  }
  if (a.target !== "claude") {
    const sk = path.join(dir, ".agents", "skills", "mcad", "SKILL.md");
    steps.push({ file: rel(sk), state: copy(path.join(src, "claude", "skills", "mcad", "SKILL.md"), sk, a.force) });
  }
  const state = (s: Step["state"]) => (s === "nový" ? tr("nový") : s === "aktualizován" ? tr("aktualizován") : s === "beze změny" ? tr("beze změny") : s === "ponechán" ? tr("ponechán") : tr("doplněn"));
  const lines = [tr("MCAD agent kit ({0}) → {1}", a.target, dir), ...steps.map((s) => `  ${state(s.state).padEnd(12)} ${s.file}`)];
  if (steps.some((s) => s.state === "ponechán")) lines.push(tr("Ponechané soubory se liší od kitu – přepsat: mcad kit {0} --force", a.target));
  lines.push(...checkLines(a.target, dir));
  lines.push(tr("Začni: zakázka začít (nástroj MCP start nebo mcad start model \"název\"); zakázku ukončí člověk: mcad end. Návod: https://www.mnastrojarna.cz/cad/agent-kit/README.md"));
  return lines.join("\n");
}
