/**
 * Počty sestavy s jednotkou (vlna 27, MG27-07) – jeden zdroj pro řádek D, `stav`, `kontrola`, `sdílet` i pás pod modelem.
 *  - `inserted` = vložené komponenty přímo v sestavě (podsestava je jedna), `subs` = kolik z nich jsou podsestavy;
 *  - `parts` = různé díly v celém stromu (do libovolné hloubky), `occ` = výskyty dílů v celém stromu (= počet kusů).
 * Dřív `parts=` v řádku D počítalo podsestavu jako jeden díl a v `kontrola` díly uvnitř, bez vysvětlení.
 */
import { sourceKey } from "./assembly";
import { tr } from "./i18n";
import type { CadDoc } from "./types";

export type AsmCounts = { inserted: number; subs: number; parts: number; occ: number };

export function asmCounts(doc: CadDoc): AsmCounts {
  const keys = new Set<string>();
  const memo = new Map<CadDoc, number>();
  const count = (d: CadDoc, trail: readonly CadDoc[]): number => {
    const hit = memo.get(d);
    if (hit !== undefined) return hit;
    if (trail.includes(d)) return 0;
    let n = 0;
    for (const c of d.components ?? []) {
      if (c.source.kind === "asm") n += count(c.source.doc, [...trail, d]);
      else {
        keys.add(sourceKey(c.source));
        n++;
      }
    }
    memo.set(d, n);
    return n;
  };
  const occ = count(doc, []);
  const comps = doc.components ?? [];
  return { inserted: comps.length, subs: comps.filter((c) => c.source.kind === "asm").length, parts: keys.size, occ };
}

/** „48 komponent (z toho 19 podsestav) · 262 různých dílů · 1895 výskytů dílů“; bez podsestav jen první dvě čísla */
export function countsText(c: AsmCounts): string {
  if (!c.subs) return tr("{0} komponent ({1} různých dílů)", c.inserted, c.parts);
  return tr("vloženo komponent {0} (z toho podsestav {1}) · různých dílů {2} · výskytů dílů celkem {3}", c.inserted, c.subs, c.parts, c.occ);
}
