/**
 * Vlna 28 (MO28-58): hrana velké sestavy je v pohledu celá, nebo žádná. Průmět zkroucené lopatky vrací i hranky nulové délky
 * (pero z nich udělá tečku – na plášti skříně i mezi lopatkami) a zakrytí podle sítě u plochy skoro rovnoběžné se směrem
 * pohledu střídá na jedné hraně vidět / nevidět po zlomcích milimetru. Co je na listu kratší než tloušťka pera, se srovná.
 */
import { simplifyRun } from "../pdf-vector";
import type { Vec2 } from "../types";

const len = (l: readonly Vec2[]) => l.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - l[i - 1][0], q[1] - l[i - 1][1]) : 0), 0);

/** čára průmětu bez zbytečných bodů; uzavřený obrys zůstane uzavřený (jinak mu na listu chyběla poslední hrana – čelo příruby v řezu) */
export const thinLine = (p: Vec2[], tol: number): Vec2[] => (Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 1e-4 ? [...simplifyRun(p.slice(0, -1), tol, true), p[0]] : simplifyRun(p, tol, false));

const away = (q: Vec2, l: readonly Vec2[]) => l.slice(1).reduce((m, b, i) => {
  const [a, dx, dy] = [l[i], b[0] - l[i][0], b[1] - l[i][1]];
  const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.min(m, Math.hypot(q[0] - a[0] - dx * t, q[1] - a[1] - dy * t));
}, Infinity);
/** nejdelší volně končící zbytek obrysu (v násobcích `dot`), který se na listu nekreslí – kolem 1,5 mm papíru */
const STUB = 20;

/**
 * Pořadí čar průmětu dílu, které se nekreslí: nulové a osamocené kratší než `dot` (navazující drobná hranka obrysu zůstane).
 * `ents` = ostatní čáry téhož průmětu; když jsou zadané, vypadne i krátký zbytek obrysu zkroucené plochy, který končí volně
 * v prázdnu (obrys plynule zmizí za plochou) – skutečná hrana vždy končí na jiné čáře.
 */
export function specks(lines: readonly (readonly Vec2[])[], dot: number, ents?: readonly (readonly Vec2[])[]): Set<number> {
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
  if (!ents) return out;
  const all = [...lines, ...ents];
  lines.forEach((l, i) => {
    if (out.has(i) || len(l) >= STUB * dot) return;
    const [a, b] = [l[0], l[l.length - 1]];
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < dot / 4) return; // drobný uzavřený obrys (díra)
    // úseky téže čáry (hrany pro kóty) její konec nedrží
    if ([a, b].some((q) => !all.some((k) => k !== l && away(q, k) < dot / 2 && k.some((e) => away(e, l) > dot / 10)))) out.add(i);
  });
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
