/**
 * Konfigurace živého sdíleného odkazu (vlna 24, kolo 5 – balík K13) na JEDNOM místě.
 *
 * Přenos jde přes Supabase Realtime (Broadcast + Presence) samostatného projektu jen pro MN CAD. Používá se jen Realtime,
 * žádné tabulky; veřejný klíč (publishable) smí být ve stránce – obsah zpráv šifruje prohlížeč a klíč je jen v odkazu.
 * Tajný klíč ani heslo databáze se nikde nepoužívají.
 *
 * Přepsání při sestavení (Next dosadí `process.env.NEXT_PUBLIC_…` do kódu):
 *   NEXT_PUBLIC_CAD_LIVE_URL = https://<projekt>.supabase.co   (off / 0 = živé sdílení vypnout)
 *   NEXT_PUBLIC_CAD_LIVE_KEY = <veřejný klíč projektu>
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

/** nejvýš účastníků v jedné relaci (rozhodnutí majitele 28. 11.) */
export const LIVE_MAX_PEERS = 10;
/** platnost pozvánky (dny) – stejně jako u běžného sdílení */
export const LIVE_INVITE_DAYS = 10;
/** verze protokolu živé relace (mění se při nekompatibilní změně zpráv) */
export const LIVE_PROTOCOL = 1;
