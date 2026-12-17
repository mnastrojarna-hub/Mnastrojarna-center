/**
 * Vlna 25 kolo 14 (stopa r24v, nález ověření kola 13 A22 – poznámky výkresu):
 *
 *  1. PROZATÍMNÍ / DOHODOU URČENÝ údaj na výkresu („Šířka drážky dle dohody se zákazníkem“, „Dimensions preliminary“,
 *     „Maße vorläufig“, „as agreed with the customer“, „nach Absprache“) šel do PDF jako HOTOVO. Takový text odkazuje
 *     na údaj, který protokol MNCADu nedokládá (dohoda mimo zadání, rozměr ještě neplatí) – je to otevřený bod jako
 *     „to be confirmed“: ✗ `handover.agent-text`, předání BLOKOVÁNO (text v dokumentu zůstane, agent ho opraví).
 *  2. VÝROBNÍ poznámka čistoty se stavem hran („Gratfrei, öl- und fettfrei“, „Bez otřepů, odmaštěno“, „Burr-free, free
 *     of oil and grease“) není údaj razítka – stav hran tu jen doprovází požadavek čistoty dílu (pokyn pro výrobu).
 *     Pravidlo údajů razítka (drawing.note-title-data) ji planě blokovalo. Samotné „Gratfrei“ zůstává údajem razítka.
 */
const fold = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/\s+/g, " ").trim();

const PROVISIONAL =
  /\b(?:(?:dle|podle|po)\s+(?:\S+\s+)?dohod\w*|predbezn\w*|prozatimn\w*|nezavazn\w*|(?:bude|budou)\s+(?:\S+\s+)?upresn\w*|upresn\w*\s+se|as agreed|per agreement|by agreement|according to (?:the )?agreement|preliminary|provisional|tentative|subject to (?:change|confirmation|agreement|approval)|not (?:yet )?final|nach\s+(?:\S+\s+)?(?:absprache|vereinbarung|rucksprache)|laut\s+(?:absprache|vereinbarung)|gema(?:ss|ß)\s+(?:absprache|vereinbarung)|vorlaufig\w*|unverbindlich\w*|wird\s+noch\s+(?:festgelegt|geklart|abgestimmt|bestimmt))\b/;

/** text výkresu odkazuje na prozatímní / dohodou určený údaj (nálezy pro `handover.agent-text`) */
export function drawingProvisional(text: string): string[] {
  const m = PROVISIONAL.exec(fold(text));
  return m ? [m[0]] : [];
}

/** požadavek čistoty dílu (bez oleje / mastnoty, odmaštěno, čistý) */
const CLEAN_SEG = /^(?:(?:ol|oel)-?\s*(?:und|u\.|&)\s*fettfrei|(?:ol|oel|fett)frei|frei von (?:ol|oel)(?: und fett)?|sauber|gereinigt|entfettet|odmasten\w*|odmastit|bez (?:oleje|mastnoty|oleje a mastnoty|necistot)|cist\w*|ocisten\w*|(?:free (?:of|from) (?:oil|grease)(?: and grease)?)|oil-? ?(?:and grease-? ?)?free|grease-?free|clean(?:ed)?|degreased)$/;

/**
 * poznámka = jen stav hran + požadavek čistoty (alespoň jeden) → výrobní poznámka, ne údaj razítka
 * (`parts` / `rest` = rozbor classifyNote)
 */
export function edgeCleanNote(parts: { key: string }[], rest: string[]): boolean {
  if (!parts.length || !parts.every((p) => p.key === "edges") || !rest.length) return false;
  return rest.every((r) => CLEAN_SEG.test(fold(r).replace(/[.;,]+$/, "")));
}
