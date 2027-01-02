/**
 * Šrafy se v místě popisu přeruší (ISO 128-50): hodnota krátké kóty v řezu stojí na řezné ploše a čáry šraf přes číslice by ji
 * znečitelnily. Šrafy průřezu sklopeného do pohledu (`rev`) zůstávají – text přes ně je překryv, kterému se rozmístění vyhne.
 */
import type { DText, Poly } from "../drawing";
import { textBox, type Box } from "../drawing-symbols";
import type { Vec2 } from "../types";

/** vzduch kolem textu [mm listu] */
const AIR = 0.6;

/** úsek úsečky p–q uvnitř obdélníku jako parametry 0…1, nebo null */
function inside(p: Vec2, q: Vec2, b: Box): [number, number] | null {
  let [t0, t1] = [0, 1];
  for (const [c, d, lo, hi] of [[p[0], q[0] - p[0], b.x0, b.x1], [p[1], q[1] - p[1], b.y0, b.y1]]) {
    if (Math.abs(d) < 1e-12) {
      if (c <= lo || c >= hi) return null;
      continue;
    }
    const [u, v] = [(lo - c) / d, (hi - c) / d];
    t0 = Math.max(t0, Math.min(u, v));
    t1 = Math.min(t1, Math.max(u, v));
  }
  return t1 - t0 > 1e-9 ? [t0, t1] : null;
}

export function hatchGaps(polys: Poly[], texts: readonly DText[]): Poly[] {
  const hatch = (p: Poly) => p.layer === "hatch" && !p.rev && !p.img && !p.fill && p.pts.length === 2;
  if (!texts.length || !polys.some(hatch)) return polys;
  const boxes = texts.filter((t) => t.s.trim()).map((t) => textBox(t)).map((b): Box => ({ x0: b.x0 - AIR, x1: b.x1 + AIR, y0: b.y0 - AIR, y1: b.y1 + AIR }));
  let cut = false;
  const out = polys.flatMap((p): Poly[] => {
    if (!hatch(p)) return [p];
    const [a, b] = p.pts;
    const gaps = boxes.flatMap((x) => inside(a, b, x) ?? []);
    if (!gaps.length) return [p];
    cut = true;
    const at = (t: number): Vec2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const parts: Poly[] = [];
    let from = 0;
    const pairs = gaps.flatMap((g, i): [number, number][] => (i % 2 ? [] : [[g, gaps[i + 1]]])).sort((x, y) => x[0] - y[0]);
    for (const [g0, g1] of [...pairs, [1, 1]]) {
      if (g0 - from > 1e-6) parts.push({ ...p, pts: [at(from), at(g0)] });
      from = Math.max(from, g1);
    }
    return parts;
  });
  return cut ? out : polys;
}
