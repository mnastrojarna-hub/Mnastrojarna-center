/**
 * Kolo 11 (msg3, bod 7): úvod `zakázka začít` / `mncad start` / MCP `start` v en/de citoval text kapitol návodu pro AI –
 * ten je jen česky („Výsledek: řádek předání …“ uprostřed anglické odpovědi). Pro jiný jazyk než češtinu se kapitoly
 * necitují: odpověď odkáže na úplná pravidla v jazyce agenta (AGENT_RULES_URL) a přidá doporučenou cestu v tom jazyce
 * (agent-path.ts). Čeština beze změny.
 */
import { agentPathSection, pathLang } from "../agent-path";
import { AGENT_RULES_URL, type PolicyLang } from "../agent-strict-policy";
import { tr } from "../i18n";
import { quoteGuideText } from "../w25msg/guide-quote";

/** řádky místo citace českých kapitol (null = čeština – kapitoly se citují celé) */
export function foreignStartBody(docs: string, lang: PolicyLang): string[] | null {
  if (lang === "cs") return null;
  return [
    tr("Otisk dokumentace: {0} · kapitoly povinné pro druh úlohy jsou v úplných pravidlech ve tvém jazyce: {1} – přečti je celé; doporučená cesta:", docs, AGENT_RULES_URL[lang]),
    "",
    quoteGuideText(agentPathSection(pathLang(lang))),
  ];
}
