/** Síť živé relace pro CLI (vlna 26, M26-01): tytéž cesty jako prohlížeč – Supabase Realtime + záloha store.php webu. */
import { AutoTransport } from "../live/auto";
import { liveConfig } from "../live/config";
import { PhpStore, PhpTransport, type LiveStore } from "../live/php";
import { SupabaseTransport, type LiveTransport } from "../live/transport";
import { guardedShareStore } from "../cli/share-guard";

type Env = Record<string, string | undefined>;
export const originOf = (env: Env) => (env.MNCAD_ORIGIN || "https://mnastrojarna.cz").replace(/\/+$/, "").replace(/\/cad$/, "");
/** úložiště slotů a nouzového režimu; ze zdrojového stromu a v testech vypnuté, dokud ho někdo výslovně nezadá (share-guard.ts) */
export function liveStoreUrl(env: Env): string | null {
  const own = (env.NEXT_PUBLIC_CAD_LIVE_STORE ?? "").trim();
  if (/^(0|off|false|no)$/i.test(own)) return null;
  if (/^https?:/i.test(own)) return own.replace(/\/?$/, "/");
  const g = guardedShareStore(env, undefined);
  if (g !== undefined) return /^https?:/i.test(g) ? g.replace(/\/?$/, "/") : null;
  return `${originOf(env)}/cad/share/`;
}
export function cliTransport(env: Env): LiveTransport {
  const cfg = liveConfig();
  const base = liveStoreUrl(env);
  if (!cfg && !base) throw new Error("live: živé sdílení je vypnuté (NEXT_PUBLIC_CAD_LIVE_URL=off)");
  return new AutoTransport(cfg ? new SupabaseTransport(cfg) : null, base ? new PhpTransport({ base }) : null);
}
export const cliStore = (env: Env): LiveStore | undefined => {
  const base = liveStoreUrl(env);
  return base ? new PhpStore(base) : undefined;
};
/** firemní proxy: WebSocket i fetch Node ji použijí jen s NODE_USE_ENV_PROXY (na loopback se nezapíná) */
export function proxyEnv(env: Env): Env {
  const px = env.HTTPS_PROXY || env.https_proxy;
  const url = (env.NEXT_PUBLIC_CAD_LIVE_URL ?? "").trim();
  if (!px || env.NODE_USE_ENV_PROXY || /^https?:\/\/(127\.|localhost|\[::1\])/i.test(url)) return env;
  return { ...env, NODE_USE_ENV_PROXY: "1", NODE_NO_WARNINGS: env.NODE_NO_WARNINGS ?? "1" };
}
