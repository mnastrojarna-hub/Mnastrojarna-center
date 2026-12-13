import { UsageError } from "./args";
import { tr } from "../i18n";

/** platná hodnota `--share-store` / `MNCAD_SHARE_STORE`: adresa http(s)://… nebo vypnuto */
export const SHARE_STORE_VALUE = /^(https?:\/\/\S+|off|0|false|no)$/i;

/** `MNCAD_SHARE_STORE` (prázdná = nenastavená); neplatná hodnota = chyba použití, ne tiché sdílení jinam */
export function shareStoreFromEnv(env: Record<string, string | undefined>): string | undefined {
  const v = (env.MNCAD_SHARE_STORE ?? "").trim();
  if (!v) return undefined;
  if (!SHARE_STORE_VALUE.test(v)) throw new UsageError(tr("volba „{0}“ potřebuje adresu http(s)://… nebo off", "MNCAD_SHARE_STORE"));
  return v;
}

/**
 * Vlna 25 a15: běh ze zdrojového stromu (`npm run mncad`, MNCAD_REPORT_CHECKOUT=1) ani test nesmí sdílet do skutečného
 * úložiště odkazů na mnastrojarna.cz – stejné pravidlo jako u automatického hlášení (zkoušky v repu nikdy neposílají na
 * produkci). Bez výslovného `--share-store` je úložiště vypnuté (`off`): `sdílet` vytvoří dlouhý odkaz s daty v adrese
 * (mode=link), nic se nikam neodešle. Vědomě sdílet: `--share-store <URL>` nebo `MNCAD_SHARE=1`.
 */
export function guardedShareStore(env: Record<string, string | undefined>, explicit: string | undefined): string | undefined {
  // vlna 25 kolo 12 (mcpx): `MNCAD_SHARE_STORE` = táž volba jako `--share-store` pro každý vstup (run, serve, mcp, selftest)
  explicit ??= shareStoreFromEnv(env);
  if (explicit !== undefined) return explicit;
  const want = (env.MNCAD_SHARE ?? "").trim().toLowerCase();
  if (["1", "on", "true", "yes", "zap", "ano"].includes(want)) return undefined;
  if (env.MNCAD_REPORT_CHECKOUT === "1" || env.NODE_ENV === "test" || env.VITEST || env.MNCAD_E2E) return "off";
  return undefined;
}
