/** KT28-10: hodnota úhlu, přes kterou vede čára jiné kóty, si najde jiný poloměr oblouku (jen kóty umístěné programem). */
import { withAnnotations, type DrawingResult } from "../drawing";
import type { DrawingAnnotation } from "../types";
import { overlapsAll } from "../w26vykres/frame-gap";

const STEPS = [4, -4, 8, -8, 12, 16, 20, 26];

export function angleRoom(res: DrawingResult, anns0: readonly DrawingAnnotation[]): { anns: DrawingAnnotation[]; before: number; after: number } {
  let anns = [...anns0];
  const count = (a: DrawingAnnotation[]) => overlapsAll(withAnnotations(res, a));
  const before = count(anns);
  let n = before;
  for (const a of anns0) {
    if (!n) break;
    if (a.type !== "dim" || a.kind !== "angle" || a.placed === "user") continue;
    const rest = count(anns.filter((x) => x.id !== a.id));
    if (rest >= n) continue; // kóta sama v žádném překryvu není
    for (const d of STEPS) {
      const offset = a.offset + d;
      if (offset < 6) continue;
      const next = anns.map((x) => (x.id === a.id ? ({ ...x, offset } as DrawingAnnotation) : x));
      const m = count(next);
      if (m < n) [anns, n] = [next, m];
      if (n <= rest) break;
    }
  }
  return { anns, before, after: n };
}
