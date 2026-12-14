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
  // vlna 25 kolo 14 (drw5): páruje se podle id poznámky, ne podle pořadí – jinak „a4 Ø40 skrz → 2× Ø6 ↧10“ vypadalo jako
  // přepojení kóty na jiný prvek (po smazání a novém přidání díry se pořadí vygenerovaných popisů posune)
  const out: string[] = [];
  const byId = new Map(before.map((a) => [a.id, a]));
  after.forEach((b, i) => {
    const a = byId.get(b.id);
    if (!a || skip.has(i) || !isDim(a) || a.type !== b.type || a.view !== b.view || (a.auto ?? "") !== (b.auto ?? "")) return;
    const la = annLabel(views, a);
    const lb = annLabel(views, b);
    if (la !== lb) out.push(`${shortId(i, after)} ${la} → ${lb}`);
  });
  return out;
}
