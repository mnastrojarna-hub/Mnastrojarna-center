/**
 * Vlna 25 kolo 13 (A21, stopa a21j – odložená sada h17): PŘEPIS ZADÁNÍ, který mění Ø díry v téže poloze.
 *
 * „zadání "Deska …, díra Ø8 skrz v 35; 20"“ a později „zadání "Deska …, díra Ø10 skrz v 35; 20"“ – dřív zůstala v zadání
 * díra Ø8 i Ø10 (skupiny děr se slučují podle Ø) a správný model podle nového zadání byl BLOKOVÁNO (Ø8 chybí). Díra jiného Ø
 * na TÝCHŽ polohách jako dřívější skupina (všechny polohy shodné, stejný počet) je táž díra přepsaná – platí nová hodnota
 * a přepis zadání dál hlásí brief-guard (K POTVRZENÍ, potvrdí zákazník). Slovo přidání („navíc“, „additionally“,
 * „zusätzlich“) přepis vylučuje (volající). Čistá funkce; napojení jedním řádkem v w25a21/brief-change.ts (mergeAcross).
 */
import type { BriefHole } from "../w25a21/brief-facts";

const eq = (a: number, b: number) => Math.abs(a - b) < 1e-6;
const key = (p: readonly [number, number]) => `${Math.round(p[0] * 1000)}|${Math.round(p[1] * 1000)}`;

/** index dřívější díry, kterou `h` přepisuje (stejné polohy, jiný Ø), nebo −1 */
export function samePlace(acc: readonly BriefHole[], h: BriefHole): number {
  if (!h.pos.length || h.chgRef) return -1;
  const want = h.pos.map(key).sort().join(";");
  return acc.findIndex((x) => x.pos.length === h.pos.length && !eq(x.d, h.d) && x.pos.map(key).sort().join(";") === want && (x.center === h.center));
}
