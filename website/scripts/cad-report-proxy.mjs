/**
 * Proxy pro skripty fronty hlášení (vlna 25, kolo 3 – stopa hook): v cloudovém prostředí Claude Code jde odchozí HTTPS
 * přes proxy z prostředí (HTTPS_PROXY / https_proxy) a teprve ta doplní hlavičku `x-cad-reader-token` (síťové tajemství
 * prostředí). `fetch` v Node 22 proměnné proxy sám nečte – bez tohoto modulu jde požadavek přímo, bez tokenu, a čtení
 * fronty skončí HTTP 401.
 *
 * Pořadí:
 *  1. bez HTTPS_PROXY / https_proxy → přímé spojení (nic se nemění);
 *  2. balík `undici` dostupný → `setGlobalDispatcher(new EnvHttpProxyAgent())` v tomtéž procesu;
 *  3. jinak vestavěný undici v Node 22 přes `NODE_USE_ENV_PROXY=1` (EnvHttpProxyAgent, čte HTTP(S)_PROXY i NO_PROXY):
 *     proměnná platí jen od startu procesu, proto se skript jednou spustí znovu se stejnými argumenty a stejným prostředím
 *     + NODE_USE_ENV_PROXY=1 (stdio zděděné, kód ukončení předán dál).
 * Adresa proxy se nikdy nevypisuje (může nést přihlašovací údaje).
 */
import { spawnSync } from "node:child_process";

/** proxy pro HTTPS z prostředí ("" = žádná) */
export function httpsProxyFromEnv(env) {
  return String(env.HTTPS_PROXY || env.https_proxy || "").trim();
}

/**
 * Zapne proxy z prostředí pro globální `fetch`. Vrací { mode }: "direct" | "undici" | "node-env" | "reexec" (+ status –
 * volající pak skončí s tímto kódem, práci udělal nový proces).
 */
export async function ensureEnvProxy({ env = process.env, argv = process.argv, execArgv = process.execArgv, spawn = spawnSync, importer = (m) => import(m) } = {}) {
  if (!httpsProxyFromEnv(env)) return { mode: "direct" };
  if (env.NODE_USE_ENV_PROXY === "1") return { mode: "node-env" };
  try {
    const u = await importer("undici");
    if (typeof u?.setGlobalDispatcher === "function" && typeof u?.EnvHttpProxyAgent === "function") {
      u.setGlobalDispatcher(new u.EnvHttpProxyAgent());
      return { mode: "undici" };
    }
  } catch {
    /* balík undici není nainstalovaný – vestavěný přes NODE_USE_ENV_PROXY */
  }
  if (env.CAD_REPORT_PROXY_REEXEC === "1") return { mode: "node-env" }; // pojistka proti smyčce
  const r = spawn(process.execPath, [...execArgv, ...argv.slice(1)], { env: { ...env, NODE_USE_ENV_PROXY: "1", CAD_REPORT_PROXY_REEXEC: "1" }, stdio: "inherit" });
  return { mode: "reexec", status: typeof r.status === "number" ? r.status : 1 };
}
