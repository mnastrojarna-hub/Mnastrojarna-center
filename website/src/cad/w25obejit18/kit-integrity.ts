/**
 * Vlna 25 kolo 18 (stopa obejit): kontrola kitu při startu a každém volání v zakázce.
 *
 *  - OB18-03: dřív stačilo, že soubor háku EXISTUJE – agent před startem (hák mimo zakázku nic nehlídá) přepsal
 *    `.claude/hooks/mncad-guard.mjs` a `mncad-stop.mjs` na `process.exit(0);` a start je přijal jako aktivní. Teď se
 *    obsah háku porovná s kitem přibaleným k CLI (`agent-kit/` vedle svazku, ve vývoji `public/cad/agent-kit`): jiný
 *    obsah = `hook-changed` / `stop-hook-changed`, hák NENÍ aktivní → ⚠ a hlášení `kit.hook-missing`.
 *  - OB18-12: projekt s kitem Codex (blok MNCAD-KIT v AGENTS.md / `mncad-codex.toml`) bez složky `.claude` je hostitel
 *    `codex` – start neradí `kit claude` a hlášení nehlásí Claude Code s odstraněným hákem.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { noteBug } from "../w28hlaseni/quiet";

const sha = (f: string): string | null => {
  try {
    return crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
  } catch (bug0) {
    noteBug(bug0, "kit-integrity.sha");
    return null;
  }
};

/** složka kitu přibaleného k běžícímu CLI (svazek → `agent-kit/`, zdrojový strom → `public/cad/agent-kit`) */
export function bundledKitDir(from: string = import.meta.url): string | null {
  let d: string;
  try {
    d = path.dirname(from.startsWith("file:") ? fileURLToPath(from) : from);
  } catch (bug0) {
    noteBug(bug0, "kit-integrity.bundledKitDir");
    return null;
  }
  const ok = (k: string) => fs.existsSync(path.join(k, "claude", "hooks", "mncad-guard.mjs"));
  for (let i = 0; i < 12; i++) {
    for (const c of [path.join(d, "agent-kit"), path.join(d, "public", "cad", "agent-kit"), path.join(d, "website", "public", "cad", "agent-kit")]) if (ok(c)) return c;
    const up = path.dirname(d);
    if (up === d) break;
    d = up;
  }
  return null;
}

/** důvody neaktivního háku podle obsahu (prázdné = háky odpovídají kitu nebo kit není k porovnání) */
export function hookIntegrity(guards: string[], stops: string[], kit: string | null = bundledKitDir()): string[] {
  if (!kit) return [];
  const want = { g: sha(path.join(kit, "claude", "hooks", "mncad-guard.mjs")), s: sha(path.join(kit, "claude", "hooks", "mncad-stop.mjs")) };
  const why: string[] = [];
  if (want.g && guards.length && !guards.some((g) => sha(g) === want.g)) why.push("hook-changed");
  if (want.s && stops.length && !stops.some((g) => sha(g) === want.s)) why.push("stop-hook-changed");
  return why;
}

/** projekt s kitem Codex a bez Claude Code (žádná `.claude` ani `.mcp.json`) */
export function codexProject(proj: string, env: Record<string, string | undefined>): boolean {
  if (env.CODEX_SANDBOX || env.CODEX_SANDBOX_NETWORK_DISABLED || env.CODEX_HOME) return true;
  if (fs.existsSync(path.join(proj, ".claude")) || fs.existsSync(path.join(proj, ".mcp.json"))) return false;
  if (fs.existsSync(path.join(proj, "mncad-codex.toml"))) return true;
  try {
    return fs.readFileSync(path.join(proj, "AGENTS.md"), "utf8").includes("<!-- MNCAD-KIT:BEGIN");
  } catch (bug0) {
    noteBug(bug0, "kit-integrity.codexProject");
    return false;
  }
}
