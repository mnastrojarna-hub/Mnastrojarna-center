/**
 * Počty sestavy s jednotkou (vlna 27, MG27-07) – jeden zdroj pro řádek D, `stav`, `kontrola`, `sdílet` i pás pod modelem.
 *  - `inserted` = vložené komponenty přímo v sestavě (podsestava je jedna), `subs` = kolik z nich jsou podsestavy;
 *  - `parts` = různé díly v celém stromu (do libovolné hloubky), `occ` = výskyty dílů v celém stromu (= počet kusů).
 * Dřív `parts=` v řádku D počítalo podsestavu jako jeden díl a v `kontrola` díly uvnitř, bez vysvětlení.
 */
import { sourceKey, type KeyMemo } from "./assembly";
import { tr } from "./i18n";
import type { AsmComponent, CadDoc } from "./types";

export type AsmCounts = { inserted: number; subs: number; parts: number; occ: number };

/** vložené komponenty, podsestavy a výskyty dílů – jen projití stromu, bez otisků obsahu (pás pod modelem se počítá při každé změně) */
export function asmOccurrences(doc: CadDoc, leaf?: (s: AsmComponent["source"]) => void): Omit<AsmCounts, "parts"> {
  const memo = new Map<CadDoc, number>();
  const count = (d: CadDoc, trail: readonly CadDoc[]): number => {
    const hit = memo.get(d);
    if (hit !== undefined) return hit;
    if (trail.includes(d)) return 0;
    let n = 0;
    for (const c of d.components ?? []) {
      if (c.source.kind === "asm") n += count(c.source.doc, [...trail, d]);
      else {
        leaf?.(c.source);
        n++;
      }
    }
    memo.set(d, n);
    return n;
  };
  const comps = doc.components ?? [];
  return { inserted: comps.length, subs: comps.filter((c) => c.source.kind === "asm").length, occ: count(doc, []) };
}

export function asmCounts(doc: CadDoc): AsmCounts {
  const keys = new Set<string>();
  const seen: KeyMemo = new Map();
  const n = asmOccurrences(doc, (s) => void keys.add(sourceKey(s, 0, seen)));
  return { ...n, parts: keys.size };
}

/** „48 komponent (z toho 19 podsestav) · 262 různých dílů · 1895 výskytů dílů“; bez podsestav jen první dvě čísla */
export function countsText(c: AsmCounts): string {
  if (!c.subs) return tr("{0} komponent ({1} různých dílů)", c.inserted, c.parts);
  return tr("vloženo komponent {0} (z toho podsestav {1}) · různých dílů {2} · výskytů dílů celkem {3}", c.inserted, c.subs, c.parts, c.occ);
}
