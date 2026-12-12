/**
 * Vlna 25 kolo 4 (stopa ux, nález cizího agenta T05): `výkres přepočítat` po změně Ø40 → Ø42 psal „kóty sedí na
 * geometrii (žádná nová hodnota)“ – počítal jen vlastní kóty uživatele, které se přesunou (`settled`). Chytré kóty a
 * popisy děr se při výpočtu listu z modelu přegenerují s novou hodnotou a do výpisu se nedostaly. Tady se porovnají
 * texty kót listu před přepočtem a po něm (stejný index, druh a pohled) – změněné jdou do řádku přepočtu.
 */
import { annLabel, shortId } from "./drawing-marks";
import type { PlacedView } from "./drawing";
import type { DrawingAnnotation } from "./types";

const isDim = (a: DrawingAnnotation) => a.type === "dim" || a.type === "callout";

/** „a3 Ø30 skrz → Ø32 skrz“ – kóty a popisy s jiným textem po přepočtu; `skip` = indexy už vypsané jinde (settled) */
export function valueChanges(views: PlacedView[], before: readonly DrawingAnnotation[], after: readonly DrawingAnnotation[], skip: ReadonlySet<number> = new Set()): string[] {
  const out: string[] = [];
  const n = Math.min(before.length, after.length);
  for (let i = 0; i < n; i++) {
    const a = before[i];
    const b = after[i];
    if (skip.has(i) || !isDim(a) || a.type !== b.type || a.view !== b.view) continue;
    const la = annLabel(views, a);
    const lb = annLabel(views, b);
    if (la !== lb) out.push(`${shortId(i, after)} ${la} → ${lb}`);
  }
  return out;
}
