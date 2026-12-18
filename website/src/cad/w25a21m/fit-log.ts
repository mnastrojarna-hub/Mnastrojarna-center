/**
 * Vlna 25 kolo 15 (A21, stopa a21m – cizí agent kola 14, T05 postřeh 4): oddíl „Změny zadání“ uváděl „díra Ø40 → Ø42“ bez
 * uložení H7, které doplněk zadání předepsal („Ø42 H7 místo Ø40“). Změna díry teď nese i novou třídu tolerance cílového
 * průměru („díra Ø40 → Ø42 H7“), když ji pozdější text zadání předepisuje a dřívější ne. Čistá funkce; napojení jedním
 * řádkem v w25a21g/brief-diff.ts (changeDiff).
 */
import { briefFits } from "../w25a21f/brief-tol";
import { fitText } from "./brief-m";

const num = (s: string) => Number(s.replace(",", "."));

/** položky změn (`items`) doplněné o třídu tolerance cílového Ø z textu `text` (proti dřívějším textům `before`) */
export function withFits(items: readonly string[], before: readonly string[], text: string): string[] {
  const old = briefFits(before.map(fitText));
  const now = briefFits([fitText(text)]).filter((f) => !old.some((o) => Math.abs(o.d - f.d) < 1e-6 && o.fit === f.fit));
  if (!now.length) return [...items];
  return items.map((it) => {
    const m = /Ø(\d+(?:,\d+)?)$/.exec(it);
    if (!m) return it;
    const f = now.find((x) => Math.abs(x.d - num(m[1])) < 1e-6);
    return f ? `${it} ${f.fit}` : it;
  });
}
