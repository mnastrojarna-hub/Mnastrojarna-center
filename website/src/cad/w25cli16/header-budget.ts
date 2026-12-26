/**
 * Vlna 25 kolo 16 (cli, CLI16-07): hlavička J / P / ? se počítá do téhož rozpočtu stručného protokolu (2 048 B). Šest
 * obecných řádků rady „?“ (~1 kB) dřív vytlačilo konkrétní ✗ (číslo řádku + text) a všechna ⚠ do protocol-full.txt.
 * Priorita teď: konkrétní ✗ > ⚠ > obecné rady – řádků rady se ukáže tolik, kolik se vejde, aby stručný protokol nesl
 * všechny ✗ (a když to jde, i ⚠); zbylé rady jsou dál v JSON `agent.advice`.
 */
import type { RunReport } from "../engine/protocol-types";
import type { AgentState } from "../engine/agent-state";
import { ADVICE_LINES_MAX, headerLines } from "../engine/agent-header";

type Short = { text: string; overflow?: unknown };

const bytes = (s: string) => new TextEncoder().encode(s).length;

/** zobrazené ✗ / ⚠ ve stručném protokolu proti záznamům reportu */
function visible(r: RunReport, text: string): { err: boolean; warn: boolean } {
  const lines = text.split("\n");
  const shown = (mark: string) => lines.filter((l) => l.startsWith(`${mark} `)).length;
  const errs = r.entries.filter((e) => e.level === "error").length;
  const warns = r.entries.filter((e) => e.level === "warn").length;
  return { err: shown("✗") >= errs, warn: shown("⚠") >= warns };
}

/**
 * Stručný protokol s hlavičkou v rozpočtu `budget`: nejvíc řádků rady (≤ 6), při kterém jsou vidět všechna ✗ i ⚠;
 * jinak všechna ✗; jinak bez rad. Vrací protokol a počet zobrazených rad.
 */
export function shortWithHeader(r: RunReport, agent: AgentState, budget: number, short: (budget: number) => Short): { s: Short; shown: number } {
  const at = (max: number) => {
    const hb = bytes(headerLines({ ...agent, adviceShown: max }).join("\n")) + 1;
    return short(Math.max(512, budget - hb));
  };
  const n = Math.min(ADVICE_LINES_MAX, agent.advice.length);
  let firstErr: { s: Short; shown: number } | null = null;
  for (let max = n; max >= 0; max--) {
    const s = at(max);
    const v = visible(r, s.text);
    if (v.err && v.warn) return { s, shown: max };
    if (v.err && !firstErr) firstErr = { s, shown: max };
  }
  return firstErr ?? { s: at(0), shown: 0 };
}
