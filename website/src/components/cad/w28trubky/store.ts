/** TR28 – společný stav okna trubky a bodů ve 3D: vybraný bod, klikání bodů, rovina a rozpracovaná dráha. */
import { useSyncExternalStore } from "react";
import type { PlaneName } from "@/cad/w28trubky/click";
import type { PathPoint } from "@/cad/w28trubky/path";

export type TubeUi = { id: string; sel: number | null; draw: boolean; plane: PlaneName | null; /** rozpracované body, které ještě nedávají trubku */ draft: PathPoint[] | null; err: string };
const none: TubeUi = { id: "", sel: null, draw: false, plane: null, draft: null, err: "" };
let cur = none;
const subs = new Set<() => void>();
export const tubeUi = (id: string): TubeUi => (cur.id === id ? cur : { ...none, id });
export function setTubeUi(id: string, p: Partial<TubeUi>) {
  cur = { ...tubeUi(id), ...p, id };
  subs.forEach((f) => f());
}
export function useTubeUi(id: string): TubeUi {
  const s = useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => cur, () => none);
  return s.id === id ? s : { ...none, id };
}
