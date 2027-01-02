/** Uložené úlohy výpočtů a krok Zpět (AU28-15) – bez závislostí, načítá se s oknem. */
import type { CadDoc } from "../types";

/** nejvíc úloh v dokumentu */
export const MAX = 20;

/** krok Zpět: úlohy spočítané po cílovém stavu zůstanou */
export function carryCalcs(target: CadDoc, from: CadDoc): CadDoc {
  if (target.calcs === from.calcs || !from.calcs?.length) return target;
  const had = new Set((target.calcs ?? []).map((t) => t.id));
  const add = from.calcs.filter((t) => !had.has(t.id));
  return add.length ? { ...target, calcs: [...(target.calcs ?? []), ...add].slice(-MAX) } : target;
}
