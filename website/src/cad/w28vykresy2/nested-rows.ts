/**
 * Vlna 28 (MO28-92): řady rovnoběžných kót od nejkratší u obrysu po nejdelší venku (ISO 129-1). Doplněné kóty dostávaly
 * první volnou řadu, takže na čepu stálo zleva Ø301, Ø340, Ø232, Ø302 a vynášecí čáry se zbytečně křížily s kótovacími.
 * Kóty si jen vymění řady, které na listu už jsou; kóta posunutá člověkem zůstane, kde je.
 */
import { withAnnotations, type DrawingResult, type PlacedView } from "../drawing";
import type { DrawingAnnotation } from "../types";
import { rowHits } from "../w27vykres/neat";
import { packable } from "../w27vykres/rows-pack";
import { dimRow } from "../w27vykres/rows-outside";
import { overlapsAll } from "../w26vykres/frame-gap";

type Row = { i: number; a: Extract<DrawingAnnotation, { type: "dim" }> & Parameters<typeof dimRow>[1]; r: ReturnType<typeof dimRow> };
/** kóta v bližší řadě překlenuje celou kótu z řady vzdálenější → vynášecí čáry té druhé kříží její kótovací čáru */
const wrong = (near: Row, far: Row): boolean => far.r.dist > near.r.dist + 1 && near.r.from <= far.r.from + 0.2 && near.r.to >= far.r.to - 0.2 && near.r.to - near.r.from > far.r.to - far.r.from + 0.6;

/** řady kót vně pohledu po stranách, od obrysu ven */
function stacks(views: readonly PlacedView[], anns: readonly DrawingAnnotation[]): Row[][] {
  const by = new Map<string, Row[]>();
  anns.forEach((a, i) => {
    const v = packable(a) ? views.find((x) => x.key === a.view && !x.brk?.length) : undefined;
    if (!v) return;
    const r = dimRow(v, a as Row["a"]);
    if (r.dist <= 0) return;
    const k = `${a.view}|${(a as Row["a"]).kind}|${r.side}`;
    (by.get(k) ?? by.set(k, []).get(k)!).push({ i, a: a as Row["a"], r });
  });
  return [...by.values()].map((l) => l.sort((p, q) => p.r.dist - q.r.dist));
}

/** kolik dvojic kót stojí v obráceném pořadí */
export const wrongRows = (views: readonly PlacedView[], anns: readonly DrawingAnnotation[]): number =>
  stacks(views, anns).reduce((n, l) => n + l.reduce((m, p, i) => m + l.slice(i + 1).filter((q) => wrong(p, q)).length, 0), 0);

const r2 = (x: number) => Math.round(x * 100) / 100;

export function nestRows(res: DrawingResult, anns0: readonly DrawingAnnotation[]): DrawingAnnotation[] {
  let anns = [...anns0];
  if (!wrongRows(res.views, anns)) return anns;
  const cost = (a: DrawingAnnotation[]) => overlapsAll(withAnnotations(res, a)) + 3 * rowHits(res, a).length;
  let now = cost(anns);
  /** nová pořadí jedné strany; přijme se jen pořadí bez nového překryvu */
  const take = (l: Row[], dist: number[]): boolean => {
    const move = (mid: boolean) => {
      const next = [...anns];
      l.forEach((x, k) => {
        if (Math.abs(dist[k] - x.r.dist) < 0.05) return;
        const { jog, ...rest } = x.a as Row["a"] & { jog?: number };
        next[x.i] = { ...rest, offset: r2(x.a.offset + x.r.side * (dist[k] - x.r.dist)), ...(jog && !mid ? { jog } : {}) } as DrawingAnnotation;
      });
      return next;
    };
    for (const mid of [false, true]) {
      const next = move(mid);
      const c = cost(next);
      if (c > now) continue;
      [anns, now] = [next, c];
      return true;
    }
    return false;
  };
  for (let n = 0; n < stacks(res.views, anns).length; n++) {
    const l = stacks(res.views, anns)[n];
    if (!l.some((p, i) => l.slice(i + 1).some((q) => wrong(p, q)))) continue;
    // celá strana najednou: výměny sousedních řad, dokud některá delší kóta stojí před kratší uvnitř ní
    const order = [...l];
    for (let pass = 0; pass < order.length; pass++)
      for (let i = 0; i + 1 < order.length; i++) {
        const j = order.findIndex((q, k) => k > i && wrong({ ...order[i], r: { ...order[i].r, dist: 0 } }, { ...q, r: { ...q.r, dist: 9 } }));
        if (j > i) order.splice(j, 0, ...order.splice(i, 1));
      }
    const rows = l.map((x) => x.r.dist);
    if (take(order, rows)) continue;
    // nejde to celé (hodnota by padla na cizí čáru) → aspoň jednotlivé dvojice
    for (let g = 0; g < 12; g++) {
      const s = stacks(res.views, anns)[n];
      const pairs = s.flatMap((p, i) => s.slice(i + 1).flatMap((q) => (wrong(p, q) ? [[p, q]] : [])));
      if (!pairs.some(([p, q]) => take([p, q], [q.r.dist, p.r.dist]))) break;
    }
  }
  return anns;
}
