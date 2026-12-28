import "server-only";
import type { Result } from "./types";

/**
 * Správa licencí MNCADu ze serveru CRM. Jde do samostatné databáze MNCADu (ne CRM) a jen přes funkce `cad_billing_admin_*`.
 * Veřejný klíč projektu smí být v kódu, sám nic neotevře. Klíč správy je jen v prostředí serveru (MNCAD_ADMIN_KEY); majitel ho
 * vydá v SQL Editoru a k modelům zákazníků nevede.
 */
const PROJECT_URL = "https://qoquknfrhhahlmwznvff.supabase.co";
const PUBLIC_KEY = "sb_publishable_l6RdTX8RH5Akf3q7EwreKA_E2_H3G8B";
/** odpovědi, které má uživatel číst doslova (raise v databázi, česky) */
const OURS = new Set(["22023", "42501", "53400"]);

export const mncadReady = (): boolean => Boolean(process.env.MNCAD_ADMIN_KEY?.trim());

export async function mncadRpc<T>(who: string, fn: string, args: Record<string, unknown> = {}): Promise<Result<T>> {
  const key = process.env.MNCAD_ADMIN_KEY?.trim();
  if (!key) return { ok: false, error: "Chybí klíč správy MNCADu (MNCAD_ADMIN_KEY) v prostředí serveru." };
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
    return { ok: false, error: "Databáze MNCADu neodpovídá. Zkus to za chvíli znovu." };
  }
  if (status < 300) return { ok: true, data: data as T };
  if (status === 404) return { ok: false, error: "V databázi MNCADu ještě není migrace licencí (postup: supabase-cad/TARIFY-NASAZENI.md)." };
  const e = data as { code?: string; message?: string } | null;
  if (e?.code === "23505") return { ok: false, error: "Firma s tímto IČO už v evidenci je." };
  if (e?.code === "23514") return { ok: false, error: "Zkontroluj vyplněné údaje: název, e-mail a IČO (8 číslic)." };
  return { ok: false, error: e?.code && OURS.has(e.code) && e.message ? `${e.message}.` : `Databáze MNCADu požadavek odmítla (${e?.code ?? status}).` };
}
