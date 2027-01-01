/**
 * Konfigurace živého sdíleného odkazu (vlna 24, kolo 5 – balík K13) na JEDNOM místě.
 *
 * Přenos jde přes Supabase Realtime (Broadcast + Presence) samostatného projektu jen pro MCAD. Používá se jen Realtime,
 * žádné tabulky; veřejný klíč (publishable) smí být ve stránce – obsah zpráv šifruje prohlížeč a klíč je jen v odkazu.
 * Tajný klíč ani heslo databáze se nikde nepoužívají.
 *
 * Přepsání při sestavení (Next dosadí `process.env.NEXT_PUBLIC_…` do kódu):
 *   NEXT_PUBLIC_CAD_LIVE_URL = https://<projekt>.supabase.co   (off / 0 = živé sdílení vypnout)
 *   NEXT_PUBLIC_CAD_LIVE_KEY = <veřejný klíč projektu>
 *   NEXT_PUBLIC_CAD_LIVE_STORE = off | https://…/cad/share/   (nouzový režim a sloty přes store.php; výchozí = vlastní
 *                                 úložiště na webu `<origin>/cad/share/`, vypnuté i s NEXT_PUBLIC_CAD_SHARE_SELF=off)
 */
export const LIVE_DEFAULT_URL = "https://qoquknfrhhahlmwznvff.supabase.co";
export const LIVE_DEFAULT_KEY = "sb_publishable_l6RdTX8RH5Akf3q7EwreKA_E2_H3G8B";

export type LiveConfig = { url: string; key: string };

let override: LiveConfig | null | undefined;
/** testy / hostitel (CLI): jiná konfigurace; null = vypnuto, undefined = zpět na prostředí */
export function setLiveConfig(c: LiveConfig | null | undefined) {
  override = c;
}

/** Konfigurace služby živého sdílení; null = vypnuto (NEXT_PUBLIC_CAD_LIVE_URL=off) */
export function liveConfig(): LiveConfig | null {
  if (override !== undefined) return override;
  // statické čtení (Next hodnotu dosadí při sestavení)
  const envUrl = (process.env.NEXT_PUBLIC_CAD_LIVE_URL ?? "").trim();
  const envKey = (process.env.NEXT_PUBLIC_CAD_LIVE_KEY ?? "").trim();
  if (/^(0|off|false|no)$/i.test(envUrl)) return null;
  const url = (envUrl || LIVE_DEFAULT_URL).replace(/\/+$/, "");
  const key = envKey || LIVE_DEFAULT_KEY;
  return url && key ? { url, key } : null;
}

let storeOverride: string | null | undefined;
/** testy / hostitel (CLI): jiná adresa store.php pro nouzový režim a sloty; null = bez nich, undefined = zpět na prostředí */
export function setLiveStoreBase(b: string | null | undefined) {
  storeOverride = b;
}
/**
 * Adresa store.php (`…/cad/share/`) pro nouzový režim živé relace (když Supabase nejde) a pro sloty (obálky pozvánek,
 * průběžný šifrovaný snímek – pozdě příchozí bez zakladatele, F5). null = vypnuto.
 */
export function liveStoreBase(): string | null {
  if (storeOverride !== undefined) return storeOverride;
  const off = /^(0|off|false|no)$/i;
  const env = (process.env.NEXT_PUBLIC_CAD_LIVE_STORE ?? "").trim();
  if (off.test(env)) return null;
  if (/^https?:\/\//i.test(env)) return env.replace(/\/?$/, "/");
  const self = (process.env.NEXT_PUBLIC_CAD_SHARE_SELF ?? "").trim();
  if (!env && off.test(self)) return null;
  const pick = env || self;
  if (/^https?:\/\//i.test(pick)) return pick.replace(/\/?$/, "/");
  const origin = typeof location !== "undefined" ? location.origin : "";
  if (!origin || origin === "null" || !/^https?:/.test(origin)) return null;
  return origin + (pick.startsWith("/") ? pick.replace(/\/?$/, "/") : "/cad/share/");
}

/** nejvýš účastníků v jedné relaci (rozhodnutí majitele 28. 11.) */
export const LIVE_MAX_PEERS = 10;
/** platnost pozvánky (dny) – stejně jako u běžného sdílení */
export const LIVE_INVITE_DAYS = 10;
/** verze protokolu živé relace (mění se při nekompatibilní změně zpráv) */
export const LIVE_PROTOCOL = 3;
/** obálka omezené pozvánky (SO28): starší stránka práva nezná, jiné číslo protokolu ji k relaci nepustí */
export const LIVE_PROTOCOL_LIMITED = 4;
