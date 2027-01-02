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
import { collisions } from "../w26vykres/collisions";
import { relayoutEdited } from "../w25drwm16/tol-relayout";
import { freeMark, shapeClashes, tidyMarks } from "./spread";
import { slideTexts } from "./neat";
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
  // hodnoty vlastních kót, které leží na ose nebo obrysu, uhnou podél kótovací čáry
  const slide = all ? slideTexts(res, anns0, anns0.flatMap((a) => (a.type === "dim" && !a.auto ? [a.id] : []))) : null;
  const slid = slide?.moved ?? [];
  if (slide) anns0 = slide.anns;
  const before = total([...anns0]);
  if (!before) return { anns: [...anns0], before, after: 0, moved: slid };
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
  // co zbylo (vlastní kóty na jedné čáře s celkovou kótou): stejné ověřené přesuny, jaké jinak jen radí hlášení „kolize: … →
  // výkres upravit a5 odsazení=20“ – výslovný příkaz je rovnou provede
  for (let k = 0; all && n && k < 8; k++) {
    const was = n;
    const now = n < before ? best : free;
    for (const c of collisions(res, now)) {
      if (!c.fix) continue;
      const f = c.fix.ann;
      tryIt(now.map((a) => (a.id === f.id ? f : a)));
      if (n < was) break;
    }
    if (n === was) break;
  }
  const old = new Map(anns0.map((a) => [a.id, a]));
  const pose = (a: DrawingAnnotation | undefined) => (a ? JSON.stringify({ ...a, placed: 0 }) : "");
  const moved = best.filter((a) => pose(old.get(a.id)) !== pose(a)).map((a) => a.id);
  // co se nepohnulo, zůstane označené jako dřív; co přesunul příkaz, přežije přegenerování Chytrých kót
  best = best.map((a) => (!moved.includes(a.id) ? (old.get(a.id) ?? a) : a.auto ? ({ ...a, placed: "user" } as DrawingAnnotation) : a));
  return { anns: best, before, after: n, moved: [...new Set([...slid, ...moved])] };
}

export const overlapsOn = (res: DrawingResult, anns: DrawingAnnotation[]) => sheetOverlaps(withAnnotations(res, anns));

const pose = (a: DrawingAnnotation) => JSON.stringify({ ...a, placed: 0 });
/**
 * Právě vložená nebo přepsaná značka, kóta či popis: najde si místo bez překryvu (totéž, co dělá textový příkaz) a kóty a popisy,
 * které umístil program, jí uhnou. `moved` = místo, kam uživatel klikl, bylo obsazené.
 */
export function settleAnn(res: DrawingResult, anns: readonly DrawingAnnotation[], id: string, o: Partial<DrawingOptions>): { anns: DrawingAnnotation[]; moved: boolean; others: number } {
  const a = anns.find((x) => x.id === id);
  if (!a) return { anns: [...anns], moved: false, others: 0 };
  let next = [...anns];
  if (a.type === "dim" || a.type === "callout") next = relayoutEdited(res, next, id, o).anns;
  else if (a.placed !== "user") {
    const f = freeMark(res, next, a);
    if (f !== a) next = next.map((x) => (x.id === id ? f : x));
  }
  if (overlapsAll(withAnnotations(res, next))) next = arrangeAnns(res, next, o).anns;
  const old = new Map(anns.map((x) => [x.id, x]));
  const diff = next.filter((x) => pose(old.get(x.id)!) !== pose(x)).map((x) => x.id);
  return { anns: next, moved: diff.includes(id), others: diff.filter((x) => x !== id).length };
}

/** co určuje rozvržení listu – změna znamená, že značky a pohledy mohou ležet jinde */
export const layoutSig = (o: Partial<DrawingOptions>) =>
  JSON.stringify([o.rowPads, o.sheet, o.scale, o.orientation, o.projection, o.views, o.section, (o.aux ?? []).map((x) => x.id), (o.cuts ?? []).map((x) => x.id), (o.details ?? []).map((x) => [x.label, x.scale]), Object.entries(o.viewOpts ?? {}).map(([k, v]) => [k, v?.scale])]);
