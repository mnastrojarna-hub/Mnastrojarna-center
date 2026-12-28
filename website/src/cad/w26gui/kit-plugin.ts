/**
 * Vlna 26 (PL26-01): kit nainstalovaný jako plugin Claude Code (`claude plugin install mncad@mnastrojarna`). Háky a MCP server pak
 * nejsou v `.claude/settings.json` ani `.mcp.json` projektu, ale ve složce pluginu – kontrola háku při startu zakázky ji musí znát,
 * jinak by hlásila `kit.hook-missing` u správně nainstalovaného pluginu. Tentýž dotaz má hák `mncad-guard.mjs` (pluginRoots).
 */
import fs from "node:fs";
import path from "node:path";
import { noteBug } from "../w28hlaseni/quiet";

type Env = Record<string, string | undefined>;
const json = (f: string): unknown => {
  try {
    return JSON.parse(fs.readFileSync(f, "utf8"));
  } catch (bug0) {
    noteBug(bug0, "kit-plugin.json");
    return null;
  }
};

/** složka nastavení uživatele Claude Code */
export const claudeHome = (env: Env, home: string) => (env.CLAUDE_CONFIG_DIR ? path.resolve(env.CLAUDE_CONFIG_DIR) : path.join(home, ".claude"));

/** složky zapnutého pluginu mncad (v pořadí, jak je Claude Code čte); prázdné = plugin není */
export function pluginRoots(env: Env, home: string, settings: readonly unknown[]): string[] {
  const isKit = (d: string) => (json(path.join(d, ".claude-plugin", "plugin.json")) as { name?: string } | null)?.name === "mncad";
  const out: string[] = [];
  const add = (d: string | undefined) => d && !out.includes(d) && isKit(d) && out.push(d);
  add(env.CLAUDE_PLUGIN_ROOT); // i `claude --plugin-dir`
  const enabled = new Set<string>();
  for (const s of settings) for (const [k, v] of Object.entries((s as { enabledPlugins?: Record<string, unknown> } | null)?.enabledPlugins ?? {})) if (/^mncad@/.test(k)) enabled[v ? "add" : "delete"](k);
  const base = path.join(claudeHome(env, home), "plugins");
  const inst = (json(path.join(base, "installed_plugins.json")) as { plugins?: Record<string, { installPath?: string; entryDeclarations?: { relativeSource?: string } }[]> } | null)?.plugins ?? {};
  const markets = json(path.join(base, "known_marketplaces.json")) as Record<string, { source?: { source?: string }; installLocation?: string }> | null;
  for (const id of enabled)
    for (const p of Array.isArray(inst[id]) ? inst[id] : []) {
      const m = markets?.[id.slice("mncad@".length)];
      if (m?.source?.source === "directory" && m.installLocation && p.entryDeclarations?.relativeSource) add(path.resolve(m.installLocation, p.entryDeclarations.relativeSource)); // místní tržiště se čte na místě
      add(p.installPath);
    }
  return out;
}
