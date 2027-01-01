/**
 * Přeurčený rozměr po dokótování (ISO 129-1, R18b): šikmá plocha nebo kužel určený úhlem i délkami, a řetězec kót uzavřený
 * nutnými rozměry. Jedna z kót patří do závorky (pomocná). U předepsaného úhlu (30°, 45°) je odvozená neokrouhlá délka, u
 * dopočteného úhlu (30,96°) úhel. Závorku dostane jen kóta z programu, a jen když tím úplnost kót neklesne.
 */
import type { DimCompleteResult } from "../dim-complete";
import { dimValue } from "../drawing-marks";
import type { PlacedView } from "../drawing";
import { dimTolOf, isAuxDim } from "../dim-tol";
import type { DrawingAnnotation } from "../types";
import { derivedAngle } from "./angle-or-length";

type Check = (anns: DrawingAnnotation[]) => DimCompleteResult | null;
type Dim = Extract<DrawingAnnotation, { type: "dim" }>;

const own = (a: DrawingAnnotation): a is Dim => a.type === "dim" && (!!a.auto || !!a.filled) && !a.text && !isAuxDim(a) && !dimTolOf(a) && !(a as { ord?: unknown }).ord;
/** hodnota, kterou konstruktér zadá (celé a půl milimetry) */
const plain = (v: number) => Math.abs(v * 2 - Math.round(v * 2)) < 1e-3;
// `paren` = závorku dal program nebo uživatel, ne Chytré kóty – přežije přegenerování po změně rozvržení listu
const asAux = (a: Dim): DrawingAnnotation => ({ ...a, prefix: `(${a.prefix ?? ""}`, suffix: `${a.suffix ?? ""})`, ...(a.auto ? { paren: true } : {}) });

export type Freed = { anns: DrawingAnnotation[]; r: DimCompleteResult; /** původní id → kóta v závorce */ made: DrawingAnnotation[] };
/** `chains(anns)` = uzavřené délkové řetězce (id členů); `mine` = kóty doplněné právě teď (značku „doplněno“ dostanou až potom) */
export function openChains(views: readonly PlacedView[], anns0: readonly DrawingAnnotation[], r0: DimCompleteResult, check: Check, chains: (anns: readonly DrawingAnnotation[]) => string[][], mine: ReadonlySet<string>, missing: (r: DimCompleteResult) => number): Freed {
  let anns = [...anns0];
  let r = r0;
  const made: DrawingAnnotation[] = [];
  const free = (a: DrawingAnnotation) => own(mine.has(a.id) ? ({ ...a, filled: true } as DrawingAnnotation) : a);
  /** řetězec smí otevřít i kóta, kterou zapsal agent: kontrola mu dřív radila přesně tuto úpravu (kóty člověka zůstanou) */
  const byAgent = (a: DrawingAnnotation) => free(a) || (a.by === "agent" && own({ ...a, filled: true } as DrawingAnnotation));
  const val = (a: DrawingAnnotation) => dimValue([...views], a as Dim);
  const over = (x: DimCompleteResult, l: readonly DrawingAnnotation[]) => (x.overdet?.length ?? 0) + chains(l).length;
  const attempt = (a: DrawingAnnotation): boolean => {
    const b = asAux(a as Dim);
    const next = anns.map((x) => (x === a ? b : x));
    const r2 = check(next);
    if (!r2 || missing(r2) > missing(r) || r2.size.ok < r.size.ok || r2.pos.ok < r.pos.ok || over(r2, next) >= over(r, anns)) return false;
    anns = next;
    r = r2;
    made.push(b);
    return true;
  };
  for (let guard = 0; guard < 12 && r.overdet?.length; guard++) {
    const hit = r.overdet.some((o) => {
      const ang = anns.find((a) => a.id === o.ann);
      if (!ang) return false;
      const lens = anns.filter((a) => a.type === "dim" && (a.kind === "horizontal" || a.kind === "vertical") && free(a) && !plain(val(a))).sort((a, b) => val(a) - val(b));
      const first = !derivedAngle(val(ang));
      return (first && lens.some(attempt)) || (free(ang) && attempt(ang)) || (!first && lens.some(attempt));
    });
    if (!hit) break;
  }
  for (let guard = 0; guard < 12; guard++) {
    const hit = chains(anns).some((ids) => {
      const l = anns.filter((a) => ids.includes(a.id) && byAgent(a)).sort((a, b) => Number(free(b)) - Number(free(a)) || Number(plain(val(a))) - Number(plain(val(b))) || val(b) - val(a));
      return l.some(attempt);
    });
    if (!hit) break;
  }
  return { anns, r, made };
}
