/**
 * Místo společného zásobníku (OK27-07): co nejblíž pravému dolnímu rohu pracovní plochy, nikdy přes kostku, okna ani tlačítka
 * přiblížení. Drží se spodním okrajem – nové řádky přibývají nahoře a hotové pod prstem neujedou.
 */
import type { Box } from "../w27okna/place";

export type Spot = { right: number; bottom: number; h: number };
const M = 8;
const cost = (s: Spot) => s.bottom + s.right * 0.5;
export function stackSpot(area: { w: number; h: number }, size: { w: number; h: number }, taken: Box[], prev?: Spot | null, minH = 48): Spot {
  const free = (right: number, bottom: number): number => {
    const x = area.w - right - size.w;
    const base = area.h - bottom;
    if (x < 0 || base > area.h - M + 0.5) return -1;
    let top = M;
    for (const t of taken) {
      if (x >= t.x + t.w + M || x + size.w + M <= t.x || t.y >= base + M) continue;
      if (t.y + t.h + M > base - minH) return -1; // leží v prvním řádku
      top = Math.max(top, t.y + t.h + M);
    }
    return base - top;
  };
  const fits = (s: Spot | null | undefined) => !!s && free(s.right, s.bottom) >= size.h;
  const rights = [M, ...taken.map((t) => area.w - t.x + M), Math.max(M, area.w - size.w - M)].filter((r) => r >= M && r + size.w <= area.w - M + 0.5);
  const bottoms = [M, ...taken.map((t) => area.h - t.y + M)].filter((b) => b >= M && area.h - b >= minH + M);
  let best: Spot | null = null;
  for (const right of rights)
    for (const bottom of bottoms) {
      const h = free(right, bottom);
      if (h < minH) continue;
      const s = { right, bottom, h };
      const [a, b] = [h >= size.h, !!best && best.h >= size.h];
      if (!best || (a && !b) || (a === b && (a ? cost(s) < cost(best) : h > best.h))) best = s;
    }
  if (prev && fits(prev) && (!best || cost(prev) - cost(best) < 40)) return { ...prev, h: free(prev.right, prev.bottom) };
  return best ?? { right: M, bottom: M, h: Math.max(minH, area.h - 2 * M) };
}
