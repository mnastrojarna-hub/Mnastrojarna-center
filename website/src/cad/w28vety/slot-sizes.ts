/**
 * Rozměry drážky pro pero, jak je model skutečně má (vlna 28, AG28-02). Drážka je ve skice zadaná osovou vzdáleností oblouků
 * a výškou roviny nad osou; zadání píše celkovou délku a hloubku od povrchu. Kontrola zadání pak obě čísla pozná jako splněná.
 */
import type { CadDoc, Feature } from "../types";

type Sketch = Extract<Feature, { type: "sketch" }>;
type Extrude = Extract<Feature, { type: "extrude" }>;
type Cyl = Extract<Feature, { type: "cylinder" }>;

export function keySlotSizes(doc: Pick<CadDoc, "features">): number[] {
  const fs = doc.features.filter((f) => !f.suppressed);
  const r3 = (x: number) => Math.round(x * 1000) / 1000;
  const out: number[] = [];
  for (const x of fs) {
    if (x.type !== "extrude" || (x as Extrude).mode !== "cut") continue;
    const sk = fs.find((f): f is Sketch => f.type === "sketch" && f.id === (x as Extrude).sketchId);
    if (!sk || sk.plane.kind !== "base" || sk.plane.name !== "XY") continue;
    for (const e of sk.entities) {
      if (e.type !== "slot") continue;
      out.push(r3(e.length + e.width));
      const at = e.cx;
      const c = fs.find((f): f is Cyl => f.type === "cylinder" && f.mode !== "cut" && f.axis === "X" && at >= f.position[0] - 1e-6 && at <= f.position[0] + f.height + 1e-6);
      const depth = c ? c.radius + c.position[2] - sk.plane.offset : 0;
      if (c && depth > 0 && depth < c.radius) out.push(r3(depth));
    }
  }
  return out;
}
