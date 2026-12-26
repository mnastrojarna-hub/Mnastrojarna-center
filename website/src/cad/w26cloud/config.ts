/**
 * Cloudová mezipaměť velkých sestav (vlna 26, C1): kde je a jestli je zapnutá.
 *
 * Zapnuto 26. 12. 2026: majitel spustil obě migrace `supabase-cad/migrations/20261226*` a celý průběh (uložit, stáhnout,
 * smazat) prošel na ostrém serveru. Bez souhlasu člověka se na server nic neposílá, ani dotaz na jeho stav.
 * `false` = aplikace nabízí jen uložení do počítače. Sestavení může přepsat: NEXT_PUBLIC_CAD_CLOUD = on | off | https://….
 */
import { LIVE_DEFAULT_KEY, LIVE_DEFAULT_URL } from "../live/config";

export const CLOUD_READY = true;
export const CLOUD_BUCKET = "cad-cloud";
export const CLOUD_DAYS = 10;
export const CLOUD_DAYS_MAX = 30;

export type CloudConfig = { url: string; key: string };
const LOOP = /^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/;

let override: CloudConfig | null | undefined;
/** hostitel (CLI) a testy: jiná adresa; null = vypnuto, undefined = zpět na výchozí */
export const setCloudConfig = (c: CloudConfig | null | undefined) => void (override = c);

/** null = cloud není zapnutý – nic se nenabízí ani neposílá */
export function cloudConfig(): CloudConfig | null {
  if (override !== undefined) return override;
  // zkouška v prohlížeči: jen adresa na tomto počítači
  const test = (globalThis as { __mncadCloud?: unknown }).__mncadCloud;
  if (test === "off") return null;
  if (typeof test === "string" && LOOP.test(test)) return { url: test, key: "test" };
  const env = (process.env.NEXT_PUBLIC_CAD_CLOUD ?? "").trim();
  if (/^(0|off|false|no)$/i.test(env)) return null;
  if (/^https?:\/\//i.test(env)) return { url: env.replace(/\/+$/, ""), key: LIVE_DEFAULT_KEY };
  return CLOUD_READY || /^(1|on|true)$/i.test(env) ? { url: LIVE_DEFAULT_URL, key: LIVE_DEFAULT_KEY } : null;
}
