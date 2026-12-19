/**
 * Text hlavičky stavu (vlna 25 – engine/agent-state.ts): řádky J, P a ? za protokolem. Samostatný lehký modul – čte ho
 * i hlavní vlákno CLI (`cli/main.ts`), které graf enginu nenačítá.
 */
import type { AgentState } from "./agent-state";

/** nejvýš tolik řádků rady za hlavičkou (zbytek je v JSON `agent.advice`) */
export const ADVICE_LINES_MAX = 6;

/** řádky hlavičky (J, P, ?) k připojení za protokol */
export function headerLines(s: AgentState, max = s.adviceShown ?? ADVICE_LINES_MAX): string[] {
  const adv = s.advice.slice(0, max).map((a) => `? ${a.code} ${a.fix.replace(/[\r\n]+/g, " ")} → ${a.chapter}`);
  return [...s.header, ...adv];
}

/** text odpovědi s hlavičkou na konci */
export const withHeader = (text: string, s: AgentState): string => `${text.replace(/\n+$/, "")}\n${headerLines(s).join("\n")}`;
