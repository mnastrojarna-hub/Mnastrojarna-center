/**
 * Vlna 25 kolo 13 (stopa msg4, ověření kola 12 bod 8 – Z7): zpráva BLOKOVÁNO říkala „Odkaz: … – ověřen jako příjemce …;
 * k předání neuvolněn“, ale hlavička J téhož předání `link=none` – zpráva brala odkaz zakázky (msg-truth.ts
 * `messageLinkFallback`), J jen odkaz sdílený v TOMTO běhu. Jeden zdroj: odkaz, který zpráva BLOKOVÁNO jmenuje, se zapíše
 * do záznamu předání (provenance.ts `rememberHandover`) a J ho převezme (engine/agent-state.ts `linkOf`):
 * ověřený = `link=verified`, neověřený = `link=unverified`. Stav zůstává BLOKOVÁNO (verified=0), odkaz se nepředává.
 * Napojení: w25msg/msg-data.ts (jeden řádek).
 */
import type { CadDoc } from "../types";
import type { MsgLink } from "../w25msg/msg-truth";

export async function syncBlockedLink(doc: CadDoc, link: MsgLink | null): Promise<void> {
  // kolo 15 (drw6): i HOTOVO / K POTVRZENÍ – zpráva uvádí odkaz bez výhrady (ověření z dřívějšího běhu platí,
  // w25drw6/link-last.ts) → J link=verified; odkaz s výhradou („sdílený dříve … neověřen“, starší stav) se nepředává → J beze změny
  if (!link?.url || (link.held !== "blocked" && (link.held || !link.verified))) return;
  const [{ handoverOf, rememberHandover, outputOriginKey }, { modelRev }, { jobOf }] = await Promise.all([import("../provenance"), import("../engine/result-key"), import("../job")]);
  const key = outputOriginKey(jobOf(doc)?.id, modelRev(doc));
  const rec = handoverOf(key);
  if (!rec || rec.link) return; // odkaz předání (ověřený branou QR / `předat … odkaz`) má přednost
  rememberHandover(key, { ...rec, link: { url: link.url, verified: link.verified, ...(link.verified ? {} : { unverified: true as const }) } });
}

/** J pro BLOKOVÁNO bez odkazu v běhu: odkaz ze záznamu předání (ověřený / neověřený), jinak null = beze změny */
export function blockedLinkVerdict(rec: { state: string; link: { url: string; verified: boolean } | null } | null): "verified" | "unverified" | null {
  if (!rec?.link) return null;
  if (rec.state !== "blokovano") return rec.link.verified ? "verified" : null; // kolo 15 (drw6): odkaz zprávy bez výhrady
  return rec.link.verified ? "verified" : "unverified";
}
