/**
 * Štítek původu u sdíleného odkazu (vlna 25, A10 – kap. 4a.3 plánu). Odesílatel přidá do obsahu odkazu strojový štítek
 * (`originMachine` – NATIVNÍ / S IMPORTEM / NEOVĚŘENO, zakázka, otisk deníku, otisk geometrie); vlastní úložiště na webu
 * (`/cad/share/store.php`) ho po nahrání podepíše HMAC-SHA256 spolu s otiskem SHA-256 uložených bajtů. Příjemce na
 * stránce odkazu tlačítkem Ověřit: (1) přehraje deník zakázky z obsahu odkazu v čisté relaci a porovná geometrii
 * s dokumentem (engine/provenance-replay.ts `proveDoc`), (2) zeptá se serveru, jestli podpis štítku a uložených bajtů
 * platí (`?origin=<id>`). Štítek NATIVNÍ se ukáže jen, když obojí projde.
 */
import { originMachine, parseOriginMachine, type StampInfo } from "./provenance";
import type { CadDoc } from "./types";
import { selfStoreBase } from "./share";

/** strojový štítek pro odkaz; null = dokument bez zakázky a bez importu (štítek nemá) */
export async function shareOriginTag(doc: CadDoc): Promise<string | null> {
  const { exportOriginFor } = await import("./engine/provenance-replay");
  const o = exportOriginFor(doc);
  return o ? originMachine(o) : null;
}

/** štítek z obsahu odkazu */
export const payloadOrigin = (origin: string | undefined | null): StampInfo | null => (origin ? parseOriginMachine(origin) : null);

export type ShareSignature =
  | { signed: false; reason: "none" | "network" | "notfound" }
  | { signed: true; valid: boolean; origin: string; sha: string; at: number; why?: string };

/** podpis štítku na serveru úložiště (`store.php?origin=<id>`) – platí jen se shodným otiskem uložených bajtů */
export async function shareSignature(storeId: string, store?: string | null): Promise<ShareSignature> {
  const base = store !== undefined ? (store ? store.replace(/\/?$/, "/") : null) : selfStoreBase();
  if (!base || !/^[0-9A-Za-z]{8,12}$/.test(storeId)) return { signed: false, reason: "notfound" };
  let res: Response;
  try {
    res = await fetch(`${base}?origin=${encodeURIComponent(storeId)}`, { credentials: "same-origin", cache: "no-store" });
  } catch {
    return { signed: false, reason: "network" };
  }
  if (res.status === 404 || res.status === 410) return { signed: false, reason: "notfound" };
  let j: { signed?: boolean; valid?: boolean; origin?: string; sha?: string; at?: number; why?: string } = {};
  try {
    j = (await res.json()) as typeof j;
  } catch {
    return { signed: false, reason: "network" };
  }
  if (!res.ok || !j.signed) return { signed: false, reason: res.ok ? "none" : "network" };
  return { signed: true, valid: !!j.valid, origin: String(j.origin ?? ""), sha: String(j.sha ?? ""), at: Number(j.at ?? 0), ...(j.why ? { why: String(j.why) } : {}) };
}
