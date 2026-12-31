/**
 * MO28-104: kusy pole drží svůj vzor. Změna vazby nebo polohy vzoru dřív pohnula jen jím (jedna lopatka ze 46 o 5 mm vedle) a stupně
 * volnosti počítaly každý kus pole jako volný díl. Kdo chce kusy samostatné, dá „Rozpojit pole“.
 */
import { patternPlacement } from "../assembly";
import type { AsmComponent, CadDoc, Placement } from "../types";

const near = (a: Placement, b: Placement): boolean =>
  a.position.every((v, i) => Math.abs(v - b.position[i]) < 1e-3) &&
  a.rotation.every((v, i) => {
    const d = Math.abs(v - b.rotation[i]) % 360;
    return Math.min(d, 360 - d) < 1e-3;
  });

/** kusy, které stojí přesně na svém místě v poli a nic jiného je nedrží (vlastní vazba, ukotvení, pružina): kus → vzor a pořadí */
export function patternHeld(doc: CadDoc): Map<string, { base: AsmComponent; k: number }> {
  const out = new Map<string, { base: AsmComponent; k: number }>();
  const comps = doc.components ?? [];
  if (!comps.some((c) => c.pattern?.def)) return out;
  const mated = new Set((doc.mates ?? []).filter((m) => !m.suppressed).flatMap((m) => [m.a, m.b, m.c, m.d].flatMap((r) => (r ? [r.compId] : []))));
  for (const base of comps) {
    const p = base.pattern?.def;
    if (!p) continue;
    comps
      .filter((c) => c.pattern?.id === base.pattern!.id && c.id !== base.id)
      .forEach((c, i) => {
        if (!mated.has(c.id) && !c.fixed && !c.spring && near(c.placement, patternPlacement(base.placement, p, i + 1))) out.set(c.id, { base, k: i + 1 });
      });
  }
  return out;
}

/** nové polohy kusů, jejichž vzor se mezi `prev` a `next` pohnul (kus, který se pohnul sám, se nechá) */
export function followedPlacements(prev: CadDoc, next: readonly AsmComponent[]): Map<string, Placement> {
  const out = new Map<string, Placement>();
  const now = new Map(next.map((c) => [c.id, c]));
  const was = new Map((prev.components ?? []).map((c) => [c.id, c.placement]));
  for (const [id, { base, k }] of patternHeld(prev)) {
    const b = now.get(base.id)?.placement;
    const c = now.get(id)?.placement;
    if (!b || !c || near(b, base.placement) || !near(c, was.get(id)!)) continue;
    out.set(id, patternPlacement(b, base.pattern!.def!, k));
  }
  return out;
}

/** dokument po přesunu komponenty rukou: kusy pole jdou se vzorem */
export function followPattern(prev: CadDoc, next: CadDoc): CadDoc {
  const at = followedPlacements(prev, next.components ?? []);
  return at.size ? { ...next, components: next.components!.map((c) => (at.has(c.id) ? { ...c, placement: at.get(c.id)! } : c)) } : next;
}
