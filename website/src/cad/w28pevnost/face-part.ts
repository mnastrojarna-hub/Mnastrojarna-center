/**
 * LT28-19 – zatížení nebo podpora jen na části plochy: `podpora F5 část Z 690 850`. Čep nebo píst dosedá na kus dlouhého válce, celá
 * plocha by ho držela mnohem tužeji. Část se píše za pravidlo plochy a cestuje s ním, na síti se bere po prvcích.
 */
import type { TetMesh, V3 } from "./mesh";

export type Box = { lo: V3; hi: V3 };
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const WORDS = new Set(["cast", "within", "teil"]);
export const isPart = (s: string | undefined): boolean => s !== undefined && WORDS.has(fold(s));
export const isAxis = (s: string | undefined): boolean => s !== undefined && /^[xyz]$/i.test(s);
/** mez, která nic neomezuje; konečné číslo přežije i zápis do souboru */
const FAR = 1e9;

/** pravidlo → plochy a jejich část; část má vždy dvojice mezí za osou (kontroluje `parse.ts`) */
export function splitPart(rule: readonly string[]): { rule: string[]; box?: Box } {
  const i = rule.findIndex(isPart);
  if (i < 0) return { rule: [...rule] };
  const box: Box = { lo: [-FAR, -FAR, -FAR], hi: [FAR, FAR, FAR] };
  for (let k = i + 1; k + 2 < rule.length; k += 3) {
    const a = "xyz".indexOf(rule[k].toLowerCase());
    const [p, q] = [rule[k + 1], rule[k + 2]].map((s) => Number(s.replace(",", ".")));
    [box.lo[a], box.hi[a]] = [Math.min(p, q), Math.max(p, q)];
  }
  return { rule: rule.slice(0, i), box };
}
/** patří stěna prvku do části? rozhoduje její střed */
export function inPart(m: Pick<TetMesh, "x" | "bt">, i: number, b: Box | undefined): boolean {
  if (!b) return true;
  for (let k = 0; k < 3; k++) {
    const c = (m.x[3 * m.bt[6 * i] + k] + m.x[3 * m.bt[6 * i + 1] + k] + m.x[3 * m.bt[6 * i + 2] + k]) / 3;
    if (c < b.lo[k] || c > b.hi[k]) return false;
  }
  return true;
}

/** trojúhelník oříznutý na část → mnohoúhelník */
export function clip(tri: number[][], b: Box | undefined): number[][] {
  let P = tri;
  if (!b) return P;
  for (let k = 0; k < 3; k++)
    for (const [lim, sg] of [[b.lo[k], 1], [b.hi[k], -1]] as const) {
      const out: number[][] = [];
      for (let i = 0; i < P.length; i++) {
        const [p, q] = [P[i], P[(i + 1) % P.length]];
        const [u, v] = [sg * (p[k] - lim), sg * (q[k] - lim)];
        if (u >= 0) out.push(p);
        if (u >= 0 !== v >= 0) out.push(p.map((c, j) => c + ((q[j] - c) * u) / (u - v)));
      }
      P = out;
      if (!P.length) return P;
    }
  return P;
}
