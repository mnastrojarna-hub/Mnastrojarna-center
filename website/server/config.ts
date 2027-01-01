/**
 * Nastavení výpočetního serveru (vlna 28, SV28-01) z proměnných prostředí. Tajné údaje se čtou z prostředí nebo ze souboru,
 * nikdy z repozitáře. Popis všech proměnných: server/README.md.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { LIVE_DEFAULT_KEY, LIVE_DEFAULT_URL } from "../src/cad/live/config";

export class ConfigError extends Error {}
export type AuthMode = "mistni" | "supabase";
export type Config = {
  host: string;
  port: number;
  auth: AuthMode;
  /** soubor místních uživatelů (jen otisky klíčů) */
  usersFile: string;
  supabase: { url: string; key: string; /** klíč serveru pro vrácení minut a zápis zatížení */ serverKey: string | null };
  /** hlavní šifrovací klíč, 32 bajtů */
  masterKey: Buffer;
  dataDir: string;
  /** nešifrovaná pracovní složka jen v paměti */
  workDir: string;
  allowPlainWork: boolean;
  allowWeakIsolation: boolean;
  cli: string;
  node: string;
  /** nejvýš úloh naráz na celém serveru / na firmu */
  slots: number;
  perFirm: number;
  /** nejvýš čekajících úloh firmy */
  queueMax: number;
  /** paměť pro úlohy celkem a strop jedné [MB] */
  memoryMB: number;
  jobMemMB: number;
  jobMinutes: number;
  jobOutMB: number;
  uploadMB: number;
  /** po kolika hodinách se hotová úloha smaže */
  keepHours: number;
  mcp: boolean;
  /** veřejná adresa (odkazy ke stažení v odpovědi MCP) */
  publicUrl: string;
  origins: string[];
  /** klíč k měření zatížení; null = měření po síti nejde */
  loadKey: string | null;
  reportUrl?: string;
  trustProxy: boolean;
  /** jak často se ukládá rozpracovaný stav běžící úlohy [s] */
  snapSec: number;
};

type Env = Record<string, string | undefined>;
const MB = 1048576;

function secret(env: Env, name: string): string | null {
  const f = env[`${name}_FILE`];
  const v = f ? fs.readFileSync(f, "utf8") : env[name];
  return v?.trim() || null;
}
function num(env: Env, name: string, def: number, lo: number, hi: number): number {
  const v = env[name];
  if (v === undefined || v.trim() === "") return def;
  const n = Number(v);
  if (!Number.isFinite(n) || n < lo || n > hi) throw new ConfigError(`${name}: čekám číslo ${lo} až ${hi}`);
  return n;
}
const on = (v: string | undefined) => /^(1|ano|true|yes)$/i.test(v?.trim() ?? "");

/** svazek CLI: vedle serveru (`cad/`), jinak poslední sestavení v repozitáři */
export function findCli(env: Env, here: string): string {
  const own = env.MCAD_SERVER_CLI;
  const cands = own ? [own] : [path.join(here, "cad", "mcad.mjs")];
  if (!own)
    for (let d = here, i = 0; i < 4; i++, d = path.dirname(d)) {
      const base = path.join(d, "public", "cad", "cli");
      if (!fs.existsSync(base)) continue;
      cands.push(...fs.readdirSync(base).map((x) => path.join(base, x, "mcad.mjs")).filter((f) => fs.existsSync(f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs));
    }
  const f = cands.find((x) => fs.existsSync(x));
  if (!f) throw new ConfigError("Chybí výpočetní program mcad.mjs: sestav ho (node scripts/cad-cli-build.mjs), nebo nastav MCAD_SERVER_CLI");
  return fs.realpathSync(f);
}

/** paměť stroje nebo kontejneru [MB] */
export const machineMB = (): number => {
  const c = process.constrainedMemory?.() ?? 0;
  const t = os.totalmem();
  return Math.floor((c > 0 && c < t ? c : t) / MB);
};

/** místní režim si klíč vyrobí sám vedle uživatelů; ostrý provoz ho musí dostat zvenku */
function master(env: Env, auth: AuthMode, home: string): Buffer {
  let v = secret(env, "MCAD_SERVER_KEY");
  if (!v) {
    if (auth !== "mistni") throw new ConfigError("Chybí šifrovací klíč: nastav MCAD_SERVER_KEY_FILE (vytvoří ho příkaz: node server.mjs novy-klic)");
    const f = path.join(home, "klic");
    if (!fs.existsSync(f)) {
      fs.mkdirSync(home, { recursive: true, mode: 0o700 });
      fs.writeFileSync(f, `${Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64")}\n`, { mode: 0o600, flag: "wx" });
    }
    v = fs.readFileSync(f, "utf8").trim();
  }
  const k = Buffer.from(v, "base64");
  if (k.length !== 32) throw new ConfigError("Šifrovací klíč musí mít 32 bajtů v base64");
  return k;
}

export function readConfig(env: Env, here: string): Config {
  const auth = (env.MCAD_SERVER_AUTH?.trim() || "supabase") as AuthMode;
  if (auth !== "mistni" && auth !== "supabase") throw new ConfigError("MCAD_SERVER_AUTH: čekám supabase nebo mistni");
  const home = env.MCAD_SERVER_HOME ?? path.join(os.homedir(), ".mcad-server");
  const host = env.MCAD_SERVER_HOST ?? "127.0.0.1";
  const port = num(env, "MCAD_SERVER_PORT", 8790, 0, 65535);
  const cores = os.availableParallelism();
  const total = machineMB();
  const jobMemMB = num(env, "MCAD_SERVER_JOB_MB", Math.min(4096, Math.floor(total * 0.7)), 256, 65536);
  // serveru a systému zůstane 1 GB, nejvýš pětina
  const memoryMB = num(env, "MCAD_SERVER_MEMORY_MB", Math.max(1024, total - Math.min(1024, Math.floor(total / 5))), 512, 4_000_000);
  return {
    host,
    port,
    auth,
    usersFile: env.MCAD_SERVER_USERS ?? path.join(home, "uzivatele.json"),
    supabase: { url: (env.MCAD_SERVER_SUPABASE_URL ?? LIVE_DEFAULT_URL).replace(/\/$/, ""), key: env.MCAD_SERVER_SUPABASE_KEY ?? LIVE_DEFAULT_KEY, serverKey: secret(env, "MCAD_SERVER_DB_KEY") },
    masterKey: master(env, auth, home),
    dataDir: path.resolve(env.MCAD_SERVER_DATA ?? path.join(home, "data")),
    workDir: path.resolve(env.MCAD_SERVER_WORK ?? "/dev/shm/mcad-server"),
    allowPlainWork: on(env.MCAD_SERVER_PLAIN_WORK),
    allowWeakIsolation: on(env.MCAD_SERVER_WEAK_ISOLATION),
    cli: findCli(env, here),
    node: fs.realpathSync(process.execPath),
    slots: num(env, "MCAD_SERVER_SLOTS", Math.max(1, cores), 1, 256),
    perFirm: num(env, "MCAD_SERVER_FIRM_SLOTS", Math.max(1, Math.ceil(cores / 2)), 1, 256),
    queueMax: num(env, "MCAD_SERVER_QUEUE", 100, 1, 10_000),
    memoryMB,
    jobMemMB: Math.min(jobMemMB, memoryMB),
    jobMinutes: num(env, "MCAD_SERVER_JOB_MINUTES", 15, 1, 1440),
    jobOutMB: num(env, "MCAD_SERVER_JOB_OUT_MB", 1024, 1, 65536),
    uploadMB: num(env, "MCAD_SERVER_UPLOAD_MB", 300, 1, 4096),
    keepHours: num(env, "MCAD_SERVER_KEEP_HOURS", 24, 0.001, 24 * 90),
    mcp: on(env.MCAD_SERVER_MCP),
    publicUrl: (env.MCAD_SERVER_PUBLIC_URL ?? `http://${host === "0.0.0.0" ? "127.0.0.1" : host}:${port}`).replace(/\/$/, ""),
    origins: (env.MCAD_SERVER_ORIGINS ?? "https://mnastrojarna.cz,https://www.mnastrojarna.cz").split(",").map((x) => x.trim()).filter(Boolean),
    loadKey: secret(env, "MCAD_SERVER_LOAD_KEY"),
    ...(env.MCAD_REPORT_URL ? { reportUrl: env.MCAD_REPORT_URL } : {}),
    trustProxy: on(env.MCAD_SERVER_BEHIND_PROXY),
    snapSec: num(env, "MCAD_SERVER_SNAP_S", 10, 1, 600),
  };
}
