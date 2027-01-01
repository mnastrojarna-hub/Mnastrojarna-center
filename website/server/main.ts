/**
 * Výpočetní server MCADu (vlna 28, SV28-01) – vstup programu. Návod: server/README.md.
 *
 *   node server.mjs                                              spustí server
 *   node server.mjs novy-klic                                    vypíše nový šifrovací klíč
 *   node server.mjs uzivatel --firma F --jmeno J [--minut N]     místní režim: přidá uživatele a jednou ukáže jeho klíč
 */
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { addLocalUser, LocalAuth, SupabaseAuth } from "./auth";
import { ConfigError, machineMB, readConfig, type Config } from "./config";
import { makeHttp } from "./http";
import { probe, type JailConfig } from "./jail";
import { Reports } from "./reports";
import { Service, type Log } from "./service";

const TMPFS = 0x01021994;
const here = path.dirname(fileURLToPath(import.meta.url));

/** záznam provozu: řádek JSON s časem, číslem úlohy a čísly; názvy ani obsah do něj nepatří */
export const logLine: Log = (ev, data = {}) => void process.stdout.write(`${JSON.stringify({ t: new Date().toISOString(), ev, ...data })}\n`);

function folders(c: Config): void {
  fs.mkdirSync(c.dataDir, { recursive: true, mode: 0o700 });
  fs.mkdirSync(c.workDir, { recursive: true, mode: 0o700 });
  if (process.platform === "linux" && fs.statfsSync(c.workDir).type !== TMPFS && !c.allowPlainWork) throw new ConfigError(`Pracovní složka ${c.workDir} není v paměti (tmpfs); rozpracovaná data by zůstala na disku nešifrovaná. Nastav MCAD_SERVER_WORK na složku v paměti, na vlastním počítači jde povolit MCAD_SERVER_PLAIN_WORK=ano`);
  // zbytky po minulém běhu; rozpracované úlohy mají šifrovaný bod na disku
  for (const d of fs.readdirSync(c.workDir)) if (/^(?:S-[0-9a-z]{20}|zkouska)$/.test(d)) fs.rmSync(path.join(c.workDir, d), { recursive: true, force: true });
}
/** jeden server na složku dat: dva by si rozdělané úlohy přebírali */
function lock(c: Config): string {
  const f = path.join(c.dataDir, "zamek");
  const old = fs.existsSync(f) ? Number(fs.readFileSync(f, "utf8")) : 0;
  if (old && old !== process.pid) {
    let alive = false;
    try {
      process.kill(old, 0);
      alive = process.platform !== "linux" || /server\.mjs/.test(fs.readFileSync(`/proc/${old}/cmdline`, "utf8"));
    } catch {
      /* předchozí server neběží */
    }
    if (alive) throw new ConfigError(`Nad složkou dat už běží server (proces ${old})`);
  }
  fs.writeFileSync(f, String(process.pid), { mode: 0o600 });
  return f;
}

async function serve(version: string): Promise<void> {
  const c = readConfig(process.env, here);
  folders(c);
  const held = lock(c);
  const jail: JailConfig = { node: c.node, cli: c.cli, workDir: c.workDir };
  const p = probe(jail);
  if (p.isolation !== "kernel" && !c.allowWeakIsolation) throw new ConfigError(`Úlohy nejde oddělit od serveru (${p.why}). V kontejneru povol jmenné prostory podle návodu; na vlastním počítači jde spustit bez nich s MCAD_SERVER_WEAK_ISOLATION=ano`);
  if (p.isolation !== "kernel") {
    logLine("varovani", { text: "úlohy nejsou oddělené jádrem – jen pro vlastní počítač a vlastní zadání", why: p.why });
    if (c.auth !== "mistni" || !/^(?:127\.|localhost$|::1$)/.test(c.host)) throw new ConfigError("Bez oddělení jádrem smí server běžet jen v místním režimu na adrese 127.0.0.1");
  }
  const sb = c.auth === "supabase" ? new SupabaseAuth(c.supabase) : null;
  if (sb && !c.supabase.serverKey) logLine("varovani", { text: "MCAD_SERVER_DB_KEY chybí: nevyužité minuty se firmám nevrátí" });
  const reports = new Reports({ dataDir: c.dataDir, version, entry: fileURLToPath(import.meta.url), ...(c.reportUrl ? { reportUrl: c.reportUrl } : {}) });
  const s = new Service(c, sb ?? new LocalAuth(c.usersFile, c.dataDir), reports, p.isolation, jail, logLine, undefined, sb ? (row) => sb.load(row) : undefined);
  const fatal = (e: unknown) => {
    s.crash("proces", e);
    void s.stop().finally(() => process.exit(1));
  };
  process.on("uncaughtException", fatal);
  process.on("unhandledRejection", fatal);
  const server = makeHttp(s, version);
  s.start();
  server.listen(c.port, c.host, () => {
    const a = server.address() as { port: number };
    logLine("posloucha", { host: c.host, port: a.port, auth: c.auth, mcp: c.mcp, slots: c.slots, memory_mb: c.memoryMB, machine_mb: machineMB() });
  });
  let ending = false;
  const end = () => {
    if (ending) return;
    ending = true;
    logLine("konec");
    server.close();
    void s.stop().finally(() => {
      fs.rmSync(held, { force: true });
      process.exit(0);
    });
  };
  process.on("SIGTERM", end);
  process.on("SIGINT", end);
}

export async function main(argv: string[], version: string): Promise<void> {
  const opt = (n: string) => {
    const i = argv.indexOf(`--${n}`);
    return i < 0 ? undefined : argv[i + 1];
  };
  try {
    if (argv[0] === "novy-klic") process.stdout.write(`${randomBytes(32).toString("base64")}\n`);
    else if (argv[0] === "uzivatel") {
      const firm = opt("firma")?.trim();
      const user = opt("jmeno")?.trim();
      const m = opt("minut");
      if (!firm || !user || (m !== undefined && !(Number(m) >= 0))) throw new ConfigError("uzivatel --firma F --jmeno J [--minut N za měsíc]");
      const c = readConfig({ ...process.env, MCAD_SERVER_AUTH: "mistni" }, here);
      process.stdout.write(`${addLocalUser(c.usersFile, { user, firm, minutes: m === undefined ? null : Number(m) })}\n`);
    } else if (argv.length) throw new ConfigError("Příkazy: (nic) = spustit, novy-klic, uzivatel");
    else await serve(version);
  } catch (e) {
    if (!(e instanceof ConfigError)) throw e;
    process.stderr.write(`mcad-server: ${e.message}\n`);
    process.exitCode = 3;
  }
}
