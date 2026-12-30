import "server-only";
import type { Result } from "./types";

/**
 * Správa licencí MCADu ze serveru CRM. Jde do samostatné databáze MCADu (ne CRM) a jen přes funkce `cad_billing_admin_*`.
 * Veřejný klíč projektu smí být v kódu, sám nic neotevře. Klíč správy je jen v prostředí serveru (MNCAD_ADMIN_KEY); majitel ho
 * vydá v SQL Editoru a k modelům zákazníků nevede.
 */
const PROJECT_URL = "https://qoquknfrhhahlmwznvff.supabase.co";
const PUBLIC_KEY = "sb_publishable_l6RdTX8RH5Akf3q7EwreKA_E2_H3G8B";
/** odpovědi, které má uživatel číst doslova (raise v databázi, česky) */
const OURS = new Set(["22023", "42501", "53400"]);

export const mncadReady = (): boolean => Boolean(process.env.MNCAD_ADMIN_KEY?.trim());

/**
 * Klíč z toho, co je vložené ve Vercelu. SQL Editor kopíruje i záhlaví tabulky, uvozovky nebo nový řádek; takový text do hlavičky
 * dotazu nejde a dřív se to ukázalo jako „databáze neodpovídá“. null = klíč v textu není celý.
 */
export function adminKey(raw: string | undefined): string | null {
  const find = (s: string) => /mncad_admin_[0-9a-f]{40}(?![0-9a-f])/.exec(s)?.[0] ?? null;
  return raw ? find(raw) ?? find(raw.replace(/[^\x21-\x7e]/g, "")) : null;
}

export async function mncadRpc<T>(who: string, fn: string, args: Record<string, unknown> = {}): Promise<Result<T>> {
  if (!mncadReady()) return { ok: false, error: "Chybí klíč správy MCADu (MNCAD_ADMIN_KEY) v prostředí serveru." };
  const key = adminKey(process.env.MNCAD_ADMIN_KEY);
  if (!key) return { ok: false, error: "Ve Vercelu je v MNCAD_ADMIN_KEY něco jiného než klíč správy. Klíč začíná mncad_admin_ a má za tím 40 znaků. Vlož ho znovu celý a dej Redeploy." };
  let status: number;
  let data: unknown;
  try {
    const r = await fetch(`${process.env.MNCAD_DB_URL?.trim() || PROJECT_URL}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: {
        apikey: PUBLIC_KEY, "Content-Type": "application/json", "x-mncad-admin-key": key,
        "x-mncad-admin-who": who.replace(/[^\x20-\x7e]/g, "?"), // hlavička smí nést jen ASCII
      },
      body: JSON.stringify(args),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    status = r.status;
    const text = await r.text();
    data = text ? JSON.parse(text) : null;
  } catch {
    return { ok: false, error: "Databáze MCADu neodpovídá. Zkus to za chvíli znovu." };
  }
  if (status < 300) return { ok: true, data: data as T };
  if (status === 404) return { ok: false, error: "V databázi MCADu ještě není migrace licencí (postup: supabase-cad/TARIFY-NASAZENI.md)." };
  const e = data as { code?: string; message?: string } | null;
  if (e?.code === "23505") return { ok: false, error: "Firma s tímto IČO už v evidenci je." };
  if (e?.code === "23514") return { ok: false, error: "Zkontroluj vyplněné údaje: název, e-mail a IČO (8 číslic)." };
  return { ok: false, error: e?.code && OURS.has(e.code) && e.message ? `${e.message}.` : `Databáze MCADu požadavek odmítla (${e?.code ?? status}).` };
}
