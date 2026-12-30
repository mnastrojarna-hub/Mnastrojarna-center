/**
 * Vlna 25 kolo 7 (A21, stopa a21d): úprava textu zadání před čtením údajů (brief-facts.ts) – jedno místo pro všechny cesty
 * (`zadání` v konzoli, CLI, agentní API, řádek JSON dokumentu):
 *  - jednotky cm / dm / m / palce / in / ″ / Zoll → mm (brief-units.ts, nález N2 ověření kola 6, kolo 8: m),
 *  - „dia 8“, „diameter 8“, „průměr 8“, „Durchmesser 8“ → „Ø8“ (EN zadání „through hole dia 8“ = Ø8),
 *  - kolo 8 (a21e, w25a21e/brief-en.ts): EN polohy „at 15,15 and 85,15“ → „at 15; 15 and 85; 15“, počet slovem
 *    („two Ø6.6 holes“ → „2× Ø6.6 holes“).
 * Převod je idempotentní (převedený text už jednotku nemá).
 * Kolo 8: `alts` = druhý výklad čísel bez jednotky v zadání s jednotkami (mm / cm …) – brief-facts.ts z nich udělá výklady
 * a `předat` se zeptá (R23); `bare` = ta čísla (pro protokol a hlášku `zadání`).
 */
import { briefPhrases } from "../w28agenti/phrases"; // vlna 28 (AG28-01): běžné obraty zadání
import { briefToMm, convSummary } from "./brief-units";
import { enBrief } from "../w25a21e/brief-en";
import { briefPre } from "../w25a21f/brief-pre";
import { changeNorm } from "../w25a21g/brief-general";
import { featNorm } from "../w25a21g/brief-feat";
import { deCompounds } from "../w25a21h/brief-de";
import { briefK } from "../w25a21k/brief-k";
import { briefM } from "../w25a21m/brief-m";
import { briefN } from "../w25a21n/brief-n";

const DIA_W = /(?<![\p{L}])(?:dia\.?|diameter|průměr(?:em|u)?|prumer(?:em|u)?|durchmesser)\s*(?:of\s+|von\s+)?(?=\d)/giu;

export function briefNormalize(text: string, /** kolo 16b (a21n): dřívější zadání téže zakázky */ ctx: readonly string[] = []): { text: string; units: string; bare?: string[]; alts?: { unit: string; text: string }[] } {
  // kolo 9 (a21f): tisíce „1 200“ / „1.200“ (de), palcové zlomky „1/2 in“, poloha „bei 10/10“
  const pre = enBrief(changeNorm(featNorm(briefPre(deCompounds(briefK(briefM(briefN(briefPhrases(text), ctx)))))).replace(DIA_W, "Ø"))); // kolo 10 (a21g): „bude nakonec 55“, „místo díry Ø8“; kolo 15 (a21m): briefM; kolo 16b (a21n): briefN – obecný parser změn
  const u = briefToMm(pre);
  const out: ReturnType<typeof briefNormalize> = { text: u.text, units: u.conv.length ? convSummary(u.conv) : "" };
  if (u.bare.length && u.units.length) {
    out.bare = u.bare.map((b) => b.raw);
    out.alts = u.units.map((unit) => ({ unit, text: briefToMm(pre, { bareAs: unit }).text }));
  }
  return out;
}
