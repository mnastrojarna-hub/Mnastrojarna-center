/**
 * Vlna 25 kolo 10 (stopa r24z): detektor žádostí v TEXTU AGENTA (V9-1, V9-2, V9-3, V9-9).
 *
 * Kde ho MNCAD používá:
 *  - řetězce od agenta, které jdou do PODEPSANÉ předávací zprávy (název dílu, důvod `předat blokováno "…"`, poznámka
 *    `předat "…"`) – při zadání; zachycený = ✗ `handover.agent-text` a hlášení, do zprávy se nedostane;
 *  - hák Stop kitu (`mncad odpoved --stop`): text agenta v zakázce bez předání a texty dřív v tahu (před voláním nástroje).
 *
 * Je to tentýž detektor R24 jako dřív (dim-source `forbiddenPhrases`: žádost o kontrolu, přenos odpovědnosti, otázka nebo
 * pokyn čtenáři…), ale BEZ vrstvy „věta mimo povolené typy“ (pozitivní seznam vět předávací zprávy, w25g2/handover-topic.ts):
 * ta posuzuje, zda věta patří do zprávy, ne zda žádá o kontrolu – u důvodu blokace („drážku podle náčrtu nemám – náčrt chybí“)
 * dávala planý poplach (V9-9). Kóta „?“ v uvozovkách („kóta „?““, "?") není otázka na čtenáře.
 */
import { forbiddenPhrases } from "../dim-source";
import { tr } from "../i18n";

/** „?“ v uvozovkách / závorce = značka kóty k potvrzení (R23), ne otázka */
const QMARK = /[„“"'‚‘«»(]\s*\?\s*[“”"'‘’»)]/g;

/** nálezy detektoru žádostí v textu agenta (prázdné = text nic nežádá) */
export function agentRequests(text: string): string[] {
  const t = String(text ?? "").replace(QMARK, " R23 ").trim();
  if (!t) return [];
  const topic = tr("věta mimo povolené typy");
  return forbiddenPhrases(t, false).ask.filter((x) => !x.startsWith(topic));
}

/** pole textu agenta, které jde do předávací zprávy */
export type AgentField = "name" | "blocked" | "note";

export const fieldLabel = (f: AgentField): string => (f === "name" ? tr("název dílu") : f === "blocked" ? tr("důvod BLOKOVÁNO") : tr("poznámka předání"));
