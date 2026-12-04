/**
 * A6 / B07e (U3): entita pod kurzorem v seznamu ploch / hran (EntityMultiPick) – 3D okno i softwarový náhled ji zvýrazní
 * barvou „najeto“. Malé sdílené úložiště bez vazby přes vlastnosti (seznam je hluboko ve formuláři prvku).
 * Indexy jsou indexy tělesa před upravovaným prvkem – stejně jako výběr hran / ploch formuláře (selectedEdges / selectedFaces).
 */
import { useSyncExternalStore } from "react";

export type ListHint = { kind: "edge" | "face"; index: number } | null;

let cur: ListHint = null;
const listeners = new Set<() => void>();

export function setListHint(h: ListHint) {
  if (cur === h || (cur && h && cur.kind === h.kind && cur.index === h.index)) return;
  cur = h;
  for (const l of [...listeners]) l();
}

export function getListHint(): ListHint {
  return cur;
}

export function subscribeListHint(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useListHint(): ListHint {
  return useSyncExternalStore(subscribeListHint, getListHint, () => null);
}
