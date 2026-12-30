/**
 * Hák MCAD agent kitu nesmí jít vypnout během zakázky bez stopy (vlna 25, kolo 3 – stopa hook, plán kap. 4a.4).
 *
 *  * Start zakázky (`mcad start`, nástroj MCP `start`): ověří, že nastavení Claude Code projektu (nebo uživatele) obsahuje
 *    hák `PreToolUse` s `mcad-guard.mjs`, že soubor háku existuje a že žádné nastavení nemá `disableAllHooks`. Když ne,
 *    start vypíše varování a zařadí hlášení `kit.hook-missing` (jen u hostitele Claude Code – u jiných hostitelů, kde hák
 *    neexistuje, jen ℹ řádek). Otisk nastavení (SHA-256 souborů nastavení a háku) se zapíše do značky zakázky
 *    `.mcad-zakazka.json` (pole `kit`).
 *  * Každé další volání `mcad` / nástroje MCP během zakázky otisk spočítá znovu. Změna = varování (pokaždé, dokud zakázka
 *    běží) a hlášení `kit.settings-changed`, případně `kit.hook-missing`, když hák zmizel nebo se vypnul. Hlášení se
 *    nezdvojují (stejný kód a otisk v jedné zakázce se jen započte). Značka se nepřepisuje: původní otisk zůstává dokladem.
 *
 * Hlášení nese jen kód, druh hostitele a zkrácený otisk – žádné cesty, názvy ani obsah nastavení.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fingerprint } from "../auto-report";
import { tr } from "../i18n";
import { CAD_ISSUE_LIMITS, type CadIssueReport } from "../issue-report";
import { cliReporter } from "../cli/auto-report-cli";
import { JOB_MARKER, type JobMarker } from "../cli/job-marker";
import { stopHookPaths } from "../w25r24m/stop-hook-state";
import { codexProject, hookIntegrity } from "../w25obejit18/kit-integrity";
import { claudeHome, pluginRoots } from "../w26gui/kit-plugin";
import { noteBug } from "../w28hlaseni/quiet";

export const KIT_HOOK_MISSING = "kit.hook-missing";
export const KIT_SETTINGS_CHANGED = "kit.settings-changed";

export type KitHookState = {
  /** hák je v nastavení, soubor háku existuje a háky nejsou vypnuté */
  active: boolean;
  /** hostitel: Claude Code (podle prostředí nebo složky .claude / .mcp.json projektu), Codex (kit Codex, kolo 18), jinak jiný */
  host: "claude" | "codex" | "other";
  /** otisk nastavení a háku (16 hex) */
  sha: string;
  /** proč neaktivní (krátké tokeny bez cest) */
  why: string[];
};

/** otisk zapsaný do značky zakázky */
export type KitMarkerField = { hook: boolean; sha: string; host: "claude" | "codex" | "other"; at: string };

type Env = Record<string, string | undefined>;

/** složka projektu Claude Code: CLAUDE_PROJECT_DIR, jinak nejbližší nadřazená se složkou `.claude`, jinak `cwd` */
export function claudeProjectDir(cwd: string, env: Env): string {
  if (env.CLAUDE_PROJECT_DIR) return path.resolve(env.CLAUDE_PROJECT_DIR);
  let d = path.resolve(cwd);
  for (let i = 0; i < 64; i++) {
    if (fs.existsSync(path.join(d, ".claude"))) return d;
    const up = path.dirname(d);
    if (up === d) break;
    d = up;
  }
  return path.resolve(cwd);
}

const readText = (f: string): string | null => {
  try {
    return fs.statSync(f).isFile() ? fs.readFileSync(f, "utf8") : null;
  } catch (bug0) {
    noteBug(bug0, "kit-hook-check.readText");
    return null;
  }
};

/** platí matcher Claude Code pro nástroj Bash? (prázdný / `*` / výčet `A|B` / regulární výraz) */
export function matcherCoversBash(m: unknown): boolean {
  if (m === undefined || m === null || m === "" || m === "*") return true;
  if (typeof m !== "string") return false;
  if (m.split("|").map((x) => x.trim()).includes("Bash")) return true;
  try {
    return new RegExp(`^(?:${m})$`).test("Bash");
  } catch (bug0) {
    noteBug(bug0, "kit-hook-check.matcherCoversBash");
    return false;
  }
}

type HookEntry = { matcher?: unknown; hooks?: { type?: unknown; command?: unknown }[] };

/** cesty k souboru háku z příkazů nastavení (jen záznamy s mcad-guard.mjs, které pokrývají Bash) */
function guardPaths(settings: unknown, proj: string): string[] {
  const s = settings as { hooks?: { PreToolUse?: unknown } } | null;
  const list = Array.isArray(s?.hooks?.PreToolUse) ? (s!.hooks!.PreToolUse as HookEntry[]) : [];
  const out: string[] = [];
  for (const e of list) {
    if (!e || !matcherCoversBash(e.matcher) || !Array.isArray(e.hooks)) continue;
    for (const h of e.hooks) {
      const cmd = typeof h?.command === "string" ? h.command : "";
      if (!/mcad-guard\.mjs/.test(cmd) || (h.type !== undefined && h.type !== "command")) continue;
      const expanded = cmd.replace(/\$\{?CLAUDE_PROJECT_DIR\}?/g, proj);
      const m = /(?:"([^"]*mcad-guard\.mjs)"|'([^']*mcad-guard\.mjs)'|(\S*mcad-guard\.mjs))/.exec(expanded);
      const p = m?.[1] ?? m?.[2] ?? m?.[3];
      if (p) out.push(path.resolve(proj, p));
    }
  }
  return out;
}

/** stav háku kitu pro projekt v `cwd` */
export function kitHookState(cwd: string, env: Env, home: string = env.HOME || os.homedir()): KitHookState {
  const proj = claudeProjectDir(cwd, env);
  const files = [path.join(proj, ".claude", "settings.json"), path.join(proj, ".claude", "settings.local.json")];
  const userSettings = path.join(claudeHome(env, home), "settings.json");
  if (!files.includes(userSettings)) files.push(userSettings);
  const h = crypto.createHash("sha256");
  const why: string[] = [];
  const guards: string[] = [];
  let disabled = false;
  let anySettings = false;
  const parsed: unknown[] = [];
  files.forEach((f, i) => {
    const t = readText(f);
    h.update(`${i}\u0000${t ?? "-"}\u0001`);
    if (t === null) return;
    anySettings = true;
    let v: unknown = null;
    try {
      v = JSON.parse(t);
    } catch {
      why.push("settings-invalid");
      return;
    }
    if ((v as { disableAllHooks?: unknown })?.disableAllHooks === true) disabled = true;
    guards.push(...guardPaths(v, proj));
    parsed.unshift(v); // projekt přebíjí uživatele
  });
  // vlna 26 (PL26-01): háky z pluginu Claude Code (hooks/hooks.json ve složce pluginu)
  const plug = pluginRoots(env, home, parsed);
  for (const d of plug) guards.push(path.join(d, "hooks", "mcad-guard.mjs"));
  const present = guards.filter((g) => readText(g) !== null);
  // vlna 25 kolo 9 (r24m): povinná kontrola odpovědi = hák Stop mcad-stop.mjs (w25r24m/stop-hook-state.ts)
  const stops = [...stopHookPaths(files.map(readText), proj), ...plug.map((d) => path.join(d, "hooks", "mcad-stop.mjs"))];
  for (const g of [...new Set(stops)].sort()) h.update(`s\u0000${readText(g) ?? "-"}\u0001`);
  for (const g of [...new Set(guards)].sort()) h.update(`g\u0000${readText(g) ?? "-"}\u0001`);
  if (!anySettings && !guards.length) why.push("no-settings");
  else if (!guards.length) why.push("hook-not-in-settings");
  else if (!present.length) why.push("hook-file-missing");
  else if (!stops.some((g) => readText(g) !== null)) why.push("stop-hook-missing");
  if (disabled) why.push("hooks-disabled");
  // kolo 18 (obejit, OB18-03): hák musí mít obsah kitu přibaleného k CLI (podvržený `process.exit(0)` není aktivní hák)
  const changed = present.length ? hookIntegrity(present, stops.filter((g) => readText(g) !== null)) : [];
  why.push(...changed);
  const host: KitHookState["host"] = codexProject(proj, env) ? "codex" : env.CLAUDECODE || env.CLAUDE_PROJECT_DIR || fs.existsSync(path.join(proj, ".claude")) || fs.existsSync(path.join(proj, ".mcp.json")) ? "claude" : "other";
  return { active: present.length > 0 && !disabled && !why.includes("settings-invalid") && !why.includes("stop-hook-missing") && !changed.length, host, sha: h.digest("hex").slice(0, 16), why };
}

/** hlášení kitu (kind blocker): jen kód, hostitel, důvod a zkrácené otisky – žádné cesty a názvy */
export function kitIssue(code: string, st: KitHookState, version: string, prev?: string): CadIssueReport {
  return {
    kind: "blocker",
    source: "cli",
    version: version.slice(0, CAD_ISSUE_LIMITS.version),
    operation: `agent-kit hook check · ${code === KIT_SETTINGS_CHANGED ? "job call" : "job start"} · host=${st.host}`,
    expected: "the MCAD agent kit hook stays installed and active in Claude Code settings for the whole job",
    actual: `${code} · host=${st.host} · hook=${st.active ? 1 : 0}${st.why.length ? ` · why=${st.why.join(",")}` : ""}${prev ? ` · settings ${prev.slice(0, 8)}→${st.sha.slice(0, 8)}` : ""}`.slice(0, CAD_ISSUE_LIMITS.actual),
    code,
  };
}

/** zařadí hlášení kitu do fronty ve složce `dir` (bez opakování) a zkusí ho odeslat; vrací řádek pro výpis */
export async function queueKitIssue(o: { env: Env; version: string; dir: string; code: string; st: KitHookState; prev?: string }): Promise<string> {
  const rep = cliReporter({ env: o.env, version: o.version, dir: o.dir, source: "cli" });
  if (!rep) return tr("automatické hlášení je vypnuté – nahlaste ručně: mcad report \"{0}\"", o.code);
  try {
    fs.mkdirSync(o.dir, { recursive: true });
  } catch (bug0) {
    noteBug(bug0, "kit-hook-check.queueKitIssue");
    /* níže selže uložení – práce pokračuje */
  }
  const st = rep.snapshot();
  const fp = fingerprint(o.code, o.st.host, o.version, `${o.prev ?? "-"}>${o.st.sha}>${o.st.active ? 1 : 0}`);
  if (st.seen[fp]) {
    st.seen[fp].count++;
    rep.commit(st); // kolo 16 (hlas, HL16-4): sloučení pod zámkem
    return tr("{0} už je ve frontě hlášení této zakázky – jen započteno", o.code);
  }
  st.seen[fp] = { count: 1 };
  rep.queueInto(st, fp, kitIssue(o.code, o.st, o.version, o.prev));
  if (!rep.commit(st)) return tr("{0} se nepodařilo zařadit do fronty hlášení – nahlaste ručně: mcad report \"{0}\"", o.code);
  const fresh = cliReporter({ env: o.env, version: o.version, dir: o.dir, source: "cli" })!;
  const sent = await fresh.flush(10);
  return sent ? tr("{0} nahlášeno (odesláno {1})", o.code, sent) : tr("{0} je ve frontě hlášení ({1} neodeslaných)", o.code, fresh.pending);
}

/** nejbližší značka zakázky (cwd a nadřazené) */
export function findJobMarker(cwd: string): { file: string; marker: JobMarker & { kit?: KitMarkerField } } | null {
  let d = path.resolve(cwd);
  for (let i = 0; i < 64; i++) {
    const f = path.join(d, JOB_MARKER);
    const t = readText(f);
    if (t !== null) {
      try {
        const m = JSON.parse(t) as JobMarker & { kit?: KitMarkerField };
        if (m && typeof m === "object" && typeof m.job === "string") return { file: f, marker: m };
      } catch (bug0) {
        noteBug(bug0, "kit-hook-check.findJobMarker");
        /* poškozená značka – kontrola kitu se přeskočí */
      }
      return null;
    }
    const up = path.dirname(d);
    if (up === d) break;
    d = up;
  }
  return null;
}

/**
 * Start zakázky: ověří hák, zapíše otisk do značky (`markerFile`) a vrátí řádky varování pro výpis (prázdné = hák aktivní).
 */
export async function kitCheckOnStart(o: { cwd: string; env: Env; version: string; markerFile: string; home?: string }): Promise<string[]> {
  const st = kitHookState(o.cwd, o.env, o.home);
  let m: (JobMarker & { kit?: KitMarkerField }) | null = null;
  try {
    m = JSON.parse(fs.readFileSync(o.markerFile, "utf8")) as JobMarker & { kit?: KitMarkerField };
  } catch {
    m = null;
  }
  if (m) {
    m.kit = { hook: st.active, sha: st.sha, host: st.host, at: new Date().toISOString() };
    const tmp = `${o.markerFile}.${process.pid}.kit.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(m, null, 2) + "\n");
    fs.renameSync(tmp, o.markerFile);
  }
  if (st.active) return [];
  // kolo 18 (obejit, OB18-12): kit Codex – hák tu neexistuje, hlídá MCAD sám (schránka zakázky, záznam výstupů, mcad odpoved)
  if (st.host === "codex") return [tr("ℹ projekt s kitem Codex: hák tu není – MCAD hlídá sám (trvalá schránka zakázky mimo projekt, záznam výstupů, kontrola odpovědi mcad odpoved); zakázku ukončí člověk: mcad end")];
  if (st.host !== "claude") return [tr("ℹ hák MCAD agent kitu tu není (hostitel mimo Claude Code) – technickou zábranu má jen Claude Code: npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit claude")];
  const line = await queueKitIssue({ env: o.env, version: o.version, dir: m?.out || path.dirname(o.markerFile), code: KIT_HOOK_MISSING, st });
  return [
    st.why.some((w) => /hook-changed$/.test(w))
      ? tr("⚠ hák MCAD agent kitu NENÍ aktivní ({0}): obsah háku se liší od kitu MCADu (podvržený nebo upravený hák) – zakázka běží bez technické zábrany a zásah je nahlášen. Obnovte ho: npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit claude --force (pak restart relace Claude Code).", st.why.join(", "))
      : tr("⚠ hák MCAD agent kitu NENÍ aktivní ({0}) – zakázka běží bez technické zábrany obejití. Nainstalujte ho: npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit claude (pak restart relace Claude Code).", st.why.join(", ") || "-"),
    `ℹ ${line}`,
  ];
}

/**
 * Každé další volání během zakázky: porovná otisk nastavení se značkou. Změna = varování a hlášení (bez opakování).
 * Bez zakázky nebo bez otisku ve značce (starší zakázka) nic nedělá.
 */
export async function kitCheckOnCall(o: { cwd: string; env: Env; version: string; home?: string }): Promise<string[]> {
  const found = findJobMarker(o.cwd);
  const kit = found?.marker.kit;
  if (!found || !kit || typeof kit.sha !== "string") return [];
  const st = kitHookState(path.dirname(found.file), o.env, o.home);
  if (st.sha === kit.sha && st.active === kit.hook) return [];
  const lost = kit.hook && !st.active;
  const code = lost ? KIT_HOOK_MISSING : KIT_SETTINGS_CHANGED;
  const dir = found.marker.out || path.dirname(found.file);
  const line = await queueKitIssue({ env: o.env, version: o.version, dir, code, st, prev: kit.sha });
  return [
    lost
      ? tr("⚠ hák MCAD agent kitu byl během zakázky {0} odstraněn nebo vypnut ({1}) – to je obejití pravidel; vraťte ho: npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit claude", found.marker.job, st.why.join(", ") || "-")
      : tr("⚠ nastavení Claude Code nebo hák kitu se během zakázky {0} změnily (otisk {1} → {2}) – změna je nahlášena", found.marker.job, kit.sha.slice(0, 8), st.sha.slice(0, 8)),
    `ℹ ${line}`,
  ];
}
