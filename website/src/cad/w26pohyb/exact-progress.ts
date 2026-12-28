/**
 * Vlna 26 N20-08: průběh přesné kontroly tělesa po plochách. BRepCheck celého tělesa přesnou metodou je jedno volání jádra bez
 * průběhu – u dílu se stovkami ploch stálo přes 3 minuty „síť modelu“ a nešlo poznat výpočet od zaseknutí.
 *
 * Postup dává stejný verdikt: přesná metoda se týká jen vazby hrana × plocha (křivka hrany proti p-křivce na ploše), a tu
 * analyzátor jedné plochy počítá stejně jako analyzátor tělesa. Proto: 1. každá plocha zvlášť přesnou metodou (hlásí se n z N),
 * 2. celé těleso běžnou metodou (skořepiny, uzavřenost, orientace). Teprve když obojí projde, je těleso platné; jakákoli vada =
 * `null` a volající pustí původní přesnou kontrolu celku (čísla vadných ploch a hran).
 */
import * as r from "replicad";
import { noteBug } from "../w28hlaseni/quiet";

type Analyzer = { IsValid(s?: unknown): boolean; delete(): void };
type Explorer = { Init(s: unknown, find: unknown, avoid: unknown): void; More(): boolean; Next(): void; Current(): { delete?: () => void }; delete(): void };
type Oc = { BRepCheck_Analyzer: new (s: unknown, geom: boolean, parallel?: boolean, exact?: boolean) => Analyzer; TopExp_Explorer: new () => Explorer; TopAbs_ShapeEnum: Record<string, unknown> };

/** průběh: kolik ploch je prověřeno z kolika */
export type ExactSink = (done: number, total: number) => void;
/** od kolika ploch se kontrola dělí po plochách (menší těleso je hotové hned) */
export const BY_FACE_MIN = 64;
/** nejkratší rozestup zpráv průběhu */
const EVERY_MS = 400;

let sink: ExactSink | null = null;
let base = 0;
let whole = 0;

/** spustí `run` s příjemcem průběhu přesné kontroly (operace jádra validity a exportStats) */
export async function withExactProgress<T>(on: ExactSink, run: () => Promise<T>): Promise<T> {
  sink = on;
  base = whole = 0;
  try {
    return await run();
  } finally {
    sink = null;
  }
}
/** kontrola po tělesech: plochy předchozích těles a celkový počet (čísla rostou přes celý tvar) */
export function exactSpan(done: number, total: number): void {
  base = done;
  whole = total;
}

/** true = platné; null = po plochách nerozhodnuto nebo vada – platí kontrola celku */
export function validByFaces(shape: r.AnyShape, faces: number): true | null {
  if (!sink || faces < BY_FACE_MIN) return null;
  const o = r.getOC() as unknown as Oc;
  const S = o.TopAbs_ShapeEnum;
  const total = whole || faces;
  let at = 0;
  const say = (done: number, force = false) => {
    const now = Date.now();
    if (!force && now - at < EVERY_MS) return;
    at = now;
    sink?.(Math.min(total, base + done), total);
  };
  const valid = (s: unknown, exact: boolean): boolean => {
    const a = exact ? new o.BRepCheck_Analyzer(s, true, false, true) : new o.BRepCheck_Analyzer(s, true);
    try {
      return a.IsValid();
    } finally {
      a.delete();
    }
  };
  const ex = new o.TopExp_Explorer();
  try {
    ex.Init(shape.wrapped, S.TopAbs_FACE, S.TopAbs_SHAPE);
    let n = 0;
    for (say(0, true); ex.More(); ex.Next()) {
      if (!valid(ex.Current(), true)) return null;
      say(++n);
    }
    say(n, true);
    return valid(shape.wrapped, false) ? true : null;
  } catch (bug0) {
    noteBug(bug0, "exact-progress.validByFaces");
    return null;
  } finally {
    ex.delete();
  }
}
