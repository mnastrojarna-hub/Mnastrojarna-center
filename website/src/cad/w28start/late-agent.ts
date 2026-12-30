/**
 * VE28-11: náhrada „../agent“ pro soubory, které stránka stahuje při startu (scripts/rezy-startu.mjs, jen web). Rozbor textových
 * příkazů je pětina programu stránky a kreslení myší ho nepotřebuje; jména naplní fill-agent.ts, jakmile se agent.ts stáhne odkudkoli.
 * Kdo je volá, má předtím `await loadTextEngine()` (běh skriptu, stav, měření, pravidlo výběru…). Seznam souborů hlídá rezy.test.ts.
 */
import type * as M from "../agent";

/** jediná hodnota potřebná hned (window.mcad.version) – shodu s agent.ts hlídá rezy.test.ts */
export const AGENT_API_VERSION: typeof M.AGENT_API_VERSION = 1;
export let AGENT_COMMANDS: typeof M.AGENT_COMMANDS;
export let FEATURE_LABEL: typeof M.FEATURE_LABEL;
export let canon: typeof M.canon;
export let docStatusText: typeof M.docStatusText;
export let parseAgentText: typeof M.parseAgentText;
export let selectEdges: typeof M.selectEdges;
export let selectFaces: typeof M.selectFaces;

export function fill(m: typeof M): void {
  ({ AGENT_COMMANDS, FEATURE_LABEL, canon, docStatusText, parseAgentText, selectEdges, selectFaces } = m);
}
