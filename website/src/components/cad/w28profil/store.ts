/** OP28: společný stav výběru křivek náčrtu – 3D okno, formulář prvku a proužek nad modelem. */
import { useSyncExternalStore } from "react";
import type { SketchRole } from "@/cad/w28profil/pick";

export type PickUi = {
  /** klepnutí bere celý náčrt, nebo jednotlivé křivky */
  mode: "whole" | "curves";
  /** do kterého pole prvku klepnutí patří (tažení: profil / dráha); null = první nevyplněné */
  role: SketchRole["id"] | null;
  /** ukázat i náčrty, které už některý prvek použil */
  all: boolean;
};
const START: PickUi = { mode: "whole", role: null, all: false };
let state = START;
const subs = new Set<() => void>();
export const setPickUi = (p: Partial<PickUi>) => {
  state = { ...state, ...p };
  subs.forEach((f) => f());
};
export const resetPickUi = () => setPickUi(START);
export const usePickUi = () =>
  useSyncExternalStore(
    (f) => (subs.add(f), () => void subs.delete(f)),
    () => state,
    () => START,
  );
