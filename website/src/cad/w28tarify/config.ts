/**
 * Tarify firem (vlna 28): jestli je aplikace nabízí. O právech rozhoduje databáze
 * (`supabase-cad/migrations/20261228090000_cad_billing.sql`), stránka je jen ukazuje.
 *
 * Výchozí vypnuto: nic nového není vidět a na server nejde žádný dotaz. Kdo přijde adresou `…/cad?tarif=1` (majitel při
 * zapínání, první firmy při pilotu) nebo už je přihlášený, tarify vidí. Sestavení může přepsat: NEXT_PUBLIC_CAD_BILLING = on | off.
 */
import { LIVE_DEFAULT_KEY, LIVE_DEFAULT_URL } from "../live/config";

export const BILLING_READY = false;
export const SESSION_KEY = "mn-cad-billing-v1";
const LOOP = /^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/;

/** otevřeno adresou s `?tarif` */
export const billingInvited = (): boolean => typeof location !== "undefined" && new URLSearchParams(location.search).has("tarif");
const signedIn = (): boolean => {
  try {
    return !!localStorage.getItem(SESSION_KEY);
  } catch {
    return false;
  }
};

/** null = tarify nejsou zapnuté – nic se nenabízí ani neposílá */
export function billingConfig(): { url: string; key: string } | null {
  // zkouška v prohlížeči: jen adresa na tomto počítači
  const test = (globalThis as { __mncadBilling?: unknown }).__mncadBilling;
  if (typeof test === "string") return LOOP.test(test) ? { url: test, key: "test" } : null;
  const env = (process.env.NEXT_PUBLIC_CAD_BILLING ?? "").trim();
  if (/^(0|off|false|no)$/i.test(env)) return null;
  return BILLING_READY || /^(1|on|true)$/i.test(env) || billingInvited() || signedIn() ? { url: LIVE_DEFAULT_URL, key: LIVE_DEFAULT_KEY } : null;
}
