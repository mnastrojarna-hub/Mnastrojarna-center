/**
 * Vlna 28 (MO28-50): vnější Ø sestavy, jejíž obrys netvoří kružnice, ale kruhové pole konců (lopatky, trysky, vývody).
 * Šířka a výška obálky takového věnce závisí na natočení (3240,42 a 3273,58) – montáž potřebuje jediný Ø opsané kružnice.
 */
import type { Vec2 } from "../types";

/**
 * Poloměr opsané kružnice kolem `c`, dotýkají-li se jí tělesa rovnoměrně dokola (`polys` = body jednoho tělesa v rovině kolmo
 * k ose): aspoň pět těles bez mezery větší než 130°, nebo obrys skoro kruhový. Šestihran, čtyři patky ani výseč Ø nemají.
 */
export function ringOutline(polys: readonly (readonly Vec2[])[], c: Vec2): number | null {
  const at = (q: Vec2) => Math.hypot(q[0] - c[0], q[1] - c[1]);
  let R = 0;
  let [x0, x1, y0, y1] = [0, 0, 0, 0];
  for (const l of polys)
    for (const q of l) {
      R = Math.max(R, at(q));
      [x0, x1, y0, y1] = [Math.min(x0, q[0] - c[0]), Math.max(x1, q[0] - c[0]), Math.min(y0, q[1] - c[1]), Math.max(y1, q[1] - c[1])];
    }
  if (!(R > 0)) return null;
  const tips: number[] = [];
  let bodies = 0;
  for (const l of polys) {
    const n = tips.length;
    for (const q of l) if (at(q) > R * (1 - 2e-4) - 1e-3) tips.push(Math.atan2(q[1] - c[1], q[0] - c[0]));
    if (tips.length > n) bodies++;
  }
  if (Math.min(-x0, x1, -y0, y1) < (bodies >= 5 ? 0.85 : 0.955) * R) return null;
  tips.sort((a, b) => a - b);
  const gap = Math.max(...tips.map((a, i) => (i + 1 < tips.length ? tips[i + 1] - a : tips[0] + 2 * Math.PI - a)));
  return tips.length >= 3 && gap < (130 * Math.PI) / 180 ? R : null;
}
