/**
 * Vlna 28 (MO28-55): body na hraně bez hromadění paměti. `Edge.pointAt` z replicadu založí na každý bod nový adaptér křivky,
 * bod a vektor jádra a nechá je sběrači paměti – ten ale během jednoho dlouhého výpočtu nic neuvolní. Výkres podsestavy
 * s 247 díly tak nasbíral přes 8 GB. Tady má hrana jediný adaptér a bod se uvolní hned po přečtení.
 */
import * as r from "replicad";
import type { Vec3 } from "../types";

type Pnt = { X(): number; Y(): number; Z(): number; delete(): void };
type Adaptor = { FirstParameter(): number; LastParameter(): number; Value(t: number): Pnt; delete(): void };

/** `at(0…1)` = bod v poměrné části parametru hrany (stejně jako `Edge.pointAt`); po použití zavolat `free()` */
export function edgeReader(e: r.Edge): { at(t: number): Vec3; free(): void } {
  const oc = r.getOC() as unknown as { BRepAdaptor_Curve: new (e: unknown) => Adaptor };
  const c = new oc.BRepAdaptor_Curve(e.wrapped);
  const [a, b] = [c.FirstParameter(), c.LastParameter()];
  let live = true;
  return {
    at(t) {
      const p = c.Value(a + (b - a) * t);
      const q: Vec3 = [p.X(), p.Y(), p.Z()];
      p.delete();
      return q;
    },
    free() {
      if (live) c.delete();
      live = false;
    },
  };
}

/** body hrany v poměrných částech `ts` */
export function edgePoints(e: r.Edge, ts: readonly number[]): Vec3[] {
  const c = edgeReader(e);
  try {
    return ts.map((t) => c.at(t));
  } finally {
    c.free();
  }
}
/** `n + 1` bodů rovnoměrně po parametru hrany */
export const edgeSteps = (e: r.Edge, n: number): Vec3[] => edgePoints(e, Array.from({ length: n + 1 }, (_, i) => i / n));
