/**
 * Vstupy agenta (vlna 25, kap. 4a.1 a 4.2 plánu): co začíná každý vstup – krátké pravidlo, odkaz a „začni: zakázka začít“.
 * Popis agentního API (`window.mncad.policy`, HTTP `GET /health` a `GET /help`), úvodní řádek konzole GUI a `mncad help`.
 * Bez importů enginu – smí ho číst i hlavní vlákno CLI.
 */
import { AGENT_RULES_SHORT, AGENT_RULES_URL, AGENT_START, rulesEntryBlock, rulesStamp, type PolicyLang } from "./agent-strict-policy";

const pl = (lang: string): PolicyLang => (lang === "en" || lang === "de" ? lang : "cs");

/** pole `policy` popisu agentního API */
export const agentPolicyInfo = (lang: string): { short: string; url: string; stamp: string; start: string } => ({ short: AGENT_RULES_SHORT[pl(lang)], url: AGENT_RULES_URL[pl(lang)], stamp: rulesStamp(), start: AGENT_START[pl(lang)] });

/** úvodní blok vstupu (konzole GUI, `mncad help`, `GET /help`): pravidlo + odkaz + „začni“ + otisk */
export const agentEntryBlock = (lang: string): string => rulesEntryBlock(pl(lang));

const KIND_CS = { model: "model", drawing: "výkres", assembly: "sestava", redraw: "překreslení" } as const;

/** textový příkaz začátku zakázky (parser ho čte v každém jazyce) – `window.mncad.start(kind, title)` */
export function jobStartLine(_lang: string, kind?: string, title?: string): string {
  if (kind !== undefined && !(kind in KIND_CS)) throw new Error(`start: kind "${String(kind)}" – model | drawing | assembly | redraw`);
  const k = kind ? KIND_CS[kind as keyof typeof KIND_CS] : "model";
  const t = (title ?? "").replace(/["„“\r\n]+/g, " ").trim();
  return `zakázka začít ${k}${t ? ` "${t}"` : ""}`;
}
