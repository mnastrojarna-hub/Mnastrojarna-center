/**
 * Vlna 25 kolo 15 (stopa drw6, PREDANI-CODEX 4.3, ověření kola 14 kap. 8 + cizí agent kola 14 postřeh 2): ověření odkazu
 * mezi běhy (`--resume`, MCP, nový proces).
 *
 * Nález: běh A sdílí a ověří (✓), úložiště se vypne, běh B `odkaz ověřit` → ⚠ share.link-unverified, běh C
 * `předat blokováno "…"` → J `link=verified` a zpráva „ověřen jako příjemce“. Zakázka si pamatovala jen ÚSPĚŠNÉ ověření
 * (`shareOk`), pozdější neúspěch ho nepřepsal.
 *
 * Jedno pravidlo (platí pro zprávu i J, CLI, MCP i GUI – všechny jdou přes `messageLinkFallback`):
 *   Ověření odkazu z dřívějšího běhu se PŘENESE, když
 *     1. POSLEDNÍ výsledek `odkaz ověřit` pro tuto adresu byl ✓ (pozdější ⚠ / ✗ ho ruší – zapisuje se i neúspěch, s časem),
 *     2. obsah dokumentu se od ověření nezměnil (snímek obsahu `share-stale.ts`, např. nová kóta = změna),
 *     3. úložiště běhu odpovídá úložišti při ověření (`--share-store`; jiné nebo vypnuté = nepřenese se).
 *   Jinak je odkaz „neověřen jako příjemce“ a agent musí `odkaz ověřit` zopakovat (ve stejném běhu jako `předat`
 *   to platí vždy).
 */
import type { CadJob } from "../job";
import type { CadDoc } from "../types";
import type { JobLinkLast, JobLinkOk } from "../w25mcpx/link-verified-mark";

type Rec = (CadJob & { shareOk?: JobLinkOk; shareLast?: JobLinkLast }) | null;

/** úložiště při ověření × úložiště běhu (starý záznam bez úložiště nebo běh bez údaje = shoda) */
export function sameStore(rec: { store?: string | null }, store: string | null | undefined): boolean {
  if (rec.store === undefined || store === undefined) return true;
  return (rec.store ?? null) === (store ?? null);
}

/** proč se ověření nepřeneslo (null = přenese se) */
export async function carryBlocker(job: Rec, doc: CadDoc, url: string, store?: string | null): Promise<"none" | "failed-later" | "changed" | "store" | null> {
  const ok = job?.shareOk;
  if (!ok || !Array.isArray(ok.urls) || !ok.urls.includes(url) || !ok.snap) return "none";
  const last = job?.shareLast;
  if (last && Array.isArray(last.urls) && last.urls.includes(url) && last.ok === false) return "failed-later";
  if (!sameStore(ok, store)) return "store";
  const { shareChanges } = await import("../share-stale");
  return shareChanges(ok.snap, doc).length === 0 ? null : "changed";
}

/** ověření z dřívějšího běhu platí (viz pravidlo v záhlaví) */
export async function carriedVerification(job: Rec, doc: CadDoc, url: string, store?: string | null): Promise<boolean> {
  return (await carryBlocker(job, doc, url, store)) === null;
}
