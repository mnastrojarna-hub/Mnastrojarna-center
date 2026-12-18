/**
 * Vlna 25 kolo 12 (A21, stopa a21i – vyvrácení ověření kola 11, d12): PŘIDÁNÍ DALŠÍ DÍRY BEZ PRŮMĚRU.
 *
 * „Add a second identical hole at 60; 20.“ se dřív nečetlo: věta neměla Ø, takže nezaložila díru, a polohu 60; 20 nikdo
 * neporovnal – model s JEDNOU dírou byl HOTOVO. Teď věta přidání („přidat druhou / další / ještě jednu (stejnou) díru“,
 * „add a second / another / one more / an additional (identical) hole“, „eine weitere / zweite / zusätzliche (gleiche)
 * Bohrung“) založí díru stejného druhu jako díra, ke které se vztahuje (jediná skupina děr zadání před ní – Ø, skrz /
 * hloubka, závit), s polohami z věty. V témže zadání se sečte s původní skupinou (brief-change.ts `sumWithin`), takže
 * kontrola počtu a poloh v modelu chce obě díry. Když předchozí díra není jednoznačná (žádná nebo víc skupin), díra
 * nevznikne a věta zůstane nepřečtená → pojistka K POTVRZENÍ (w25a21h/brief-unread.ts).
 * Čisté funkce bez jádra; volá je w25a21/brief-facts.ts (napojení jedním řádkem).
 */
import type { BriefHole } from "../w25a21/brief-facts";

/** slovo přidání (text bez diakritiky); kolo 15 (a21m): „weiter“ / „further“ jako příslovce („etwas weiter nach außen“) přidáním není */
const ADD = /(?<![\p{L}])(?:pridat|pridej\w*|pridan\w*|doplnit|dals\w*|druh[aouye]\w*|jeste\s+jed\w*|navic|add\w*|another|second|additional|one\s+more|extra|further(?=\s+(?:\p{L}+\s+)?(?:holes?|bores?))|weitere\w*|zweit\w*|zusatzlich\w*|noch\s+ein\w*)(?![\p{L}])/u;
/** podstatné jméno díry (i 4. pád „díru“) */
const HOLE = /(?<![\p{L}])(?:dira|diru|diry|dire|dirou|otvor\w*|holes?|bores?|bohrung\w*|loch)(?![\p{L}])/u;

/**
 * díra přidaná větou bez průměru; `before` = díry zadání před touto větou (v témže textu), `positions` = čtení poloh
 * („20; 30“, „(20, 30)“) z brief-facts.ts. null = věta není přidání díry, nebo díra, ke které se vztahuje, není jednoznačná.
 */
export function addedHole(t: string, ft: string, before: readonly BriefHole[], positions: (t: string) => [number, number][]): BriefHole | null {
  if (!ADD.test(ft) || !HOLE.test(ft) || /[Ø⌀]|(?<![\p{L}\d])m\d/u.test(ft)) return null;
  const groups = [...new Map(before.filter((h) => !h.chgRef).map((h) => [`${h.d}|${h.thread ?? ""}`, h])).values()];
  if (groups.length !== 1) return null;
  const ref = groups[0];
  const pos = positions(t);
  const add: BriefHole = { ...ref, text: t.trim(), n: pos.length || 1, pos, center: false };
  for (const k of ["nImplicit", "chgRef", "sym", "edge", "pcr", "ang", "alt"] as const) delete add[k];
  return add;
}
