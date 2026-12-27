/**
 * Vlna 27: `výkres uspořádat` a tlačítko Uspořádat – pohledy, kóty a značky, které leží přes sebe, na volná místa.
 * Ručně posunuté pohledy se vrátí na místo podle rozvržení jen tehdy, když leží přes jiný pohled; ručně posunuté kóty a značky
 * zůstanou, dokud nic nepřekrývají (uspořádat je výslovný příkaz).
 */
import type { DrawingOptions, DrawingResult } from "../drawing";
import { sheetOverlaps } from "../drawing-overlaps";
import { withAnnotations } from "../drawing";
import type { DrawingAnnotation } from "../types";
import { clearAutoOverlaps } from "../w26koty/auto-clear";
import { moveCallouts, overlapsAll } from "../w26vykres/frame-gap";
import { shapeClashes, tidyMarks } from "./spread";
import { withViewOpt } from "./view-cmd";

/** volby bez ručních míst pohledů, které leží přes jiný pohled (null = pohledy se nepřekrývají nebo nemají ruční místo) */
export function arrangeViews(res: DrawingResult, o: Partial<DrawingOptions>): Partial<DrawingOptions> | null {
  let n = o;
  for (const k of new Set(shapeClashes(res).flat())) {
    if (n.viewOpts?.[k]?.move) n = { ...n, ...withViewOpt(n, k, { move: null }) };
    if (k.startsWith("aux:") && n.aux?.some((x) => x.label === k.slice(4) && x.at)) n = { ...n, aux: n.aux.map((x) => (x.label === k.slice(4) ? { ...x, at: undefined } : x)) };
    if (k.startsWith("cut:") && n.cuts?.some((x) => x.label === k.slice(4) && x.at)) n = { ...n, cuts: n.cuts.map((x) => (x.label === k.slice(4) ? { ...x, at: undefined } : x)) };
    if (k.startsWith("detail:") && n.details?.some((x) => x.label === k.slice(7) && x.at)) n = { ...n, details: n.details.map((x) => (x.label === k.slice(7) ? { ...x, at: undefined } : x)) };
    if (k === "iso" && n.isoAt) n = { ...n, isoAt: undefined };
  }
  return n === o ? null : n;
}

/** kóty, popisy a značky bez překryvu; `all` = i ručně umístěné (výslovný příkaz) */
export function arrangeAnns(res: DrawingResult, anns0: readonly DrawingAnnotation[], o: Partial<DrawingOptions>, all = false): { anns: DrawingAnnotation[]; before: number; after: number; moved: string[] } {
  const total = (a: DrawingAnnotation[]) => overlapsAll(withAnnotations(res, a));
  const before = total([...anns0]);
  if (!before) return { anns: [...anns0], before, after: 0, moved: [] };
  const free = all ? anns0.map((a) => (a.placed === "user" ? ({ ...a, placed: undefined } as DrawingAnnotation) : a)) : [...anns0];
  let best = [...anns0];
  let n = before;
  const tryIt = (next: DrawingAnnotation[]) => {
    const m = total(next);
    if (m < n) [best, n] = [next, m];
  };
  for (let pass = 0; pass < 2 && n; pass++) {
    const from = pass ? best : free;
    tryIt(tidyMarks(res, from).anns);
    if (n) tryIt(clearAutoOverlaps(res, n < before ? best : free, o).anns);
    if (n) tryIt(moveCallouts(res, n < before ? best : free));
  }
  const old = new Map(anns0.map((a) => [a.id, a]));
  const pose = (a: DrawingAnnotation | undefined) => (a ? JSON.stringify({ ...a, placed: 0 }) : "");
  const moved = best.filter((a) => pose(old.get(a.id)) !== pose(a)).map((a) => a.id);
  // co se nepohnulo, zůstane označené jako dřív; co přesunul příkaz, přežije přegenerování Chytrých kót
  best = best.map((a) => (!moved.includes(a.id) ? (old.get(a.id) ?? a) : a.auto ? ({ ...a, placed: "user" } as DrawingAnnotation) : a));
  return { anns: best, before, after: n, moved };
}

export const overlapsOn = (res: DrawingResult, anns: DrawingAnnotation[]) => sheetOverlaps(withAnnotations(res, anns));
