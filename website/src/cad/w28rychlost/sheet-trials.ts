/**
 * MO28-105: `výkres auto` zkouší u jednoho tělesa desítky listů a jejich rozvržení se opakují (týž formát, měřítko i místo kolem
 * pohledů – jiný je jen detail nebo přerušení, které rozvržení nemění). U skříně motoru byla polovina rozvržení i návrhů kót
 * počítaná podruhé. Drží se rozvržení posledního dílu; jiný díl, zadání, razítko nebo jazyk je zahodí.
 */
import type { DrawingResult } from "../drawing";
import type { DrawingAnnotation } from "../types";
import { uid } from "../types";
import { BIG_SHEET, MEMO_POLYS } from "./big-sheet";

export type Planned<S, P> = { smart: S; pads?: P };
type Entry = { d: DrawingResult; plans: Map<string, Planned<unknown, unknown>> };
let last: { shape: object; head: string; sheets: Map<string, Entry>; polys: number } | null = null;

/**
 * Rozvržení a návrhy kót jednoho volání pro těleso `shape`; `head` = vše ostatní, na čem list závisí (díl, razítko, výtah tvaru).
 * Návrh se vydává jako kopie s novými id – poznámky dvou listů nesmějí mít id společné a hlášení si volající doplňuje.
 */
export function sheetTrials(shape: object, head: string) {
  if (!last || last.shape !== shape || last.head !== head) last = { shape, head, sheets: new Map(), polys: 0 };
  const memo = last;
  const entry = (key: string, make: () => DrawingResult): Entry => {
    const had = memo.sheets.get(key);
    if (had) return had;
    const e: Entry = { d: make(), plans: new Map() };
    const n = e.d.polys.length;
    if (n >= BIG_SHEET) return e;
    if (memo.polys + n > MEMO_POLYS) {
      memo.sheets.clear();
      memo.polys = 0;
    }
    memo.sheets.set(key, e);
    memo.polys += n;
    return e;
  };
  return {
    sheet: (key: string, make: () => DrawingResult): DrawingResult => entry(key, make).d,
    planned: <S extends { annotations: DrawingAnnotation[]; report: object }, P>(key: string, make: () => DrawingResult, opts: string, plan: (d: DrawingResult) => Planned<S, P>): Planned<S, P> & { d: DrawingResult } => {
      const e = entry(key, make);
      let p = e.plans.get(opts) as Planned<S, P> | undefined;
      if (!p) e.plans.set(opts, (p = plan(e.d)));
      const { smart, pads } = structuredClone(p);
      return { d: e.d, pads, smart: { ...smart, annotations: smart.annotations.map((a) => ({ ...a, id: uid() })) } };
    },
  };
}
