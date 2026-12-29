/**
 * Vlna 26, stopa M1 (M26-08, A21): ZMĚNA JEN DRUHU MATERIÁLU. „…, materiál S235. Materiál nově hliník.“ se nečetla: model se
 * starým S235 prošel jako HOTOVO a správný hliníkový model byl BLOKOVÁN. Poslední věta změny platí – druh bez označení zruší
 * dřívější označení, pozdější označení zase zruší druh. Druh za „místo / instead of / statt“ je starý. Čistá funkce.
 */
import { materialIsChange } from "../w25a21j/material-change";

const OLD = /(?:^|[^\p{L}])(?:misto|namisto|instead\s+of|rather\s+than|statt|anstatt|from|von|z|ze)\s+$/u;

/** druh materiálu z poslední věty změny bez označení; null = platí označení ze zadání jako dřív */
export function changedKind(sentences: readonly string[], kinds: readonly [string, RegExp][], fold: (s: string) => string, hasDesignation: (s: string) => boolean): string | null {
  let cur: string | null = null;
  for (const s of sentences) {
    if (!materialIsChange([s])) continue;
    if (hasDesignation(s)) {
      cur = null;
      continue;
    }
    const f = fold(s);
    const hits = kinds.filter(([, re]) => {
      const m = re.exec(f);
      return m && !OLD.test(f.slice(0, m.index));
    });
    if (hits.length === 1) cur = hits[0][0];
  }
  return cur;
}
