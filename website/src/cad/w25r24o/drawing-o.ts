/**
 * Vlna 25 kolo 15 (r24x) – text výkresu: pokyn ověřit / porovnat díl podle JINÉHO dokumentu (sestava, protikus, výkres
 * zákazníka) je otevřená závislost, ne výrobní poznámka. „Verify against the assembly drawing before production“,
 * „Před výrobou ověřit podle výkresu sestavy“, „Vor Fertigung mit Zusammenbauzeichnung abgleichen“ → nehotovo.
 * Kontrola na díle samotném („Inspect flatness after machining“, „Kontrolovat rovinnost na příměrné desce“) dál prochází.
 */
import { tr } from "../i18n";

const fold = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss");

const VERB = /\b(?:verify|verified|check|checked|compare|confirm|match|reconcile|align|overit\w*|overte|zkontrol\w*|kontrol\w*|porovn\w*|sladit|sladte|odsouhlas\w*|prufen|pruefen|gepruft|abgleichen|abgleich\w*|vergleichen|kontrollieren|abstimmen)\b/;
const OTHER_DOC = /\b(?:assembly|assy|mating part|counterpart|customer(?:'s)? drawing|other drawing|sestav\w*|protikus\w*|vykres\w* zakaznik\w*|zakaznick\w* vykres\w*|zusammenbau\w*|baugruppe\w*|gegenstuck\w*|gegenstueck\w*|kundenzeichnung\w*)/;

/** pokyn porovnat podle jiného dokumentu (text listu výkresu) */
export function drawingAgainstOther(text: string): string[] {
  const f = fold(text);
  if (!VERB.test(f) || !OTHER_DOC.test(f)) return [];
  return [tr("pokyn ověřit podle jiného dokumentu: „{0}“", text.trim().slice(0, 48))];
}
