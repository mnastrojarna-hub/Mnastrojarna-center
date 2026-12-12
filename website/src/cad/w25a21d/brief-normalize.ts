/**
 * Vlna 25 kolo 7 (A21, stopa a21d): úprava textu zadání před čtením údajů (brief-facts.ts) – jedno místo pro všechny cesty
 * (`zadání` v konzoli, CLI, agentní API, řádek JSON dokumentu):
 *  - jednotky cm / dm / palce / in / ″ / Zoll → mm (brief-units.ts, nález N2 ověření kola 6),
 *  - „dia 8“, „diameter 8“, „průměr 8“, „Durchmesser 8“ → „Ø8“ (EN zadání „through hole dia 8“ = Ø8).
 * Převod je idempotentní (převedený text už jednotku nemá).
 */
import { briefToMm, convSummary } from "./brief-units";

const DIA_W = /(?<![\p{L}])(?:dia\.?|diameter|průměr(?:em|u)?|prumer(?:em|u)?|durchmesser)\s*(?:of\s+|von\s+)?(?=\d)/giu;

export function briefNormalize(text: string): { text: string; units: string } {
  const u = briefToMm(text.replace(DIA_W, "Ø"));
  return { text: u.text, units: u.conv.length ? convSummary(u.conv) : "" };
}
