/**
 * Účty a licence firem (vlna 28): adresa databáze. Jestli jsou zapnuté, řekne za běhu `cad_billing_on` (hlavní vypínač v CRM,
 * záložka MNCAD) – v kódu žádný přepínač není. O právech rozhoduje databáze
 * (`supabase-cad/migrations/20261228090000_cad_billing.sql`), stránka je jen ukazuje.
 */
import { LIVE_DEFAULT_KEY, LIVE_DEFAULT_URL } from "../live/config";

export const SESSION_KEY = "mn-cad-billing-v1";
const LOOP = /^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/;

/** null = nikam se neptat. Na místním počítači (vývoj, zkoušky) jen databáze ve `window.__mncadBilling`, a jen také místní. */
export function billingConfig(): { url: string; key: string } | null {
  if (typeof location === "undefined") return null;
  if (!LOOP.test(location.origin)) return { url: LIVE_DEFAULT_URL, key: LIVE_DEFAULT_KEY };
  const test = (globalThis as { __mncadBilling?: unknown }).__mncadBilling;
  return typeof test === "string" && LOOP.test(test) ? { url: test, key: "test" } : null;
}
/** otevřeno odkazem na přihlášení (`?ucet`); při vypnutých účtech se nestane nic */
export const accountAsked = (): boolean => new URLSearchParams(location.search).has("ucet");
