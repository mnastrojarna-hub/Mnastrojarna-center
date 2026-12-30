/**
 * Vlna 28 (MO28-58): hrana velké sestavy je v pohledu celá, nebo žádná. Průmět zkroucené lopatky vrací i hranky nulové délky
 * (pero z nich udělá tečku – na plášti skříně i mezi lopatkami) a zakrytí podle sítě u plochy skoro rovnoběžné se směrem
 * pohledu střídá na jedné hraně vidět / nevidět po zlomcích milimetru. Co je na listu kratší než tloušťka pera, se srovná.
 */
import type { Vec2 } from "../types";

const len = (l: readonly Vec2[]) => l.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - l[i - 1][0], q[1] - l[i - 1][1]) : 0), 0);

/** pořadí čar průmětu dílu, které se nekreslí: nulové a osamocené kratší než `dot` (navazující drobná hranka obrysu zůstane) */
export function specks(lines: readonly (readonly Vec2[])[], dot: number): Set<number> {
  const out = new Set<number>();
  const cell = (q: Vec2, i = 0, j = 0) => `${Math.round(q[0] / dot) + i},${Math.round(q[1] / dot) + j}`;
  const ends = new Map<string, number[]>();
  const short: number[] = [];
  lines.forEach((l, i) => {
    const n = len(l);
    if (n < 1e-3) return void out.add(i);
    if (n < dot) short.push(i);
    for (const q of [l[0], l[l.length - 1]]) ((k) => (ends.has(k) ? ends.get(k)!.push(i) : ends.set(k, [i])))(cell(q));
  });
  for (const i of short) {
    const l = lines[i];
    const joined = [l[0], l[l.length - 1]].some((q) => [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => ends.get(cell(q, a, b))?.some((k) => k !== i && [lines[k][0], lines[k][lines[k].length - 1]].some((e) => Math.hypot(e[0] - q[0], e[1] - q[1]) < dot / 4)))));
    if (!joined) out.add(i);
  }
  return out;
}

/** viditelné úseky jedné čáry (parametry 0…n): mezera i zbytek kratší než `min` zmizí; `size(a, b)` = délka úseku */
export function mendRuns(seen: readonly [number, number][], n: number, size: (a: number, b: number) => number, min: number): [number, number][] {
  const out: [number, number][] = [];
  for (const [a, b] of seen) {
    const last = out[out.length - 1];
    if (last && size(last[1], a) < min) last[1] = b;
    else out.push([a, b]);
  }
  // krátká čára, která je vidět celá, zůstane
  return out.filter(([a, b]) => (a <= 1e-9 && b >= n - 1e-9) || size(a, b) >= min);
}
