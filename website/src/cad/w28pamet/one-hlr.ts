/**
 * Vlna 28 (VE28-13): jeden výpočet průmětu místo dvou. U dílu s volnými plochami (lopatka) se nejdřív ptáme, jestli jádro našlo celý
 * obrys, a pak se teprve počítá zakrytí – obojí začíná stejnou přípravou (hrany a obrysy pro daný směr). Příprava se udělá jednou a
 * `drawProjection` replicadu ji dostane hotovou; výsledek je týž. U stovek natočených lopatek na výkrese ušetří třetinu času.
 */
import * as r from "replicad";

type Algo = { Add(s: unknown, n: number): void; Projector(p: unknown): void; Update(): void; Hide(): void; delete(): void };
type ToShape = { OutLineVCompound3d(): { IsNull(): boolean; delete(): void }; delete(): void };
type OC = { HLRBRep_Algo: new () => Algo; HLRBRep_HLRToShape: new (a: unknown) => ToShape; HLRAlgo_Projector: new (c: unknown) => { delete(): void }; BRepLib: { BuildCurves3d(s: unknown): unknown } };

export type PartHlr = { /** obrysy oblých ploch v prostoru (hrany maže volající) */ outlines(): r.Edge[]; /** průmět jako `drawProjection` */ project(): ReturnType<typeof r.drawProjection>; free(): void };

export function partHlr(shape: r.Shape3D, camera: r.ProjectionCamera): PartHlr {
  const oc = r.getOC() as unknown as OC;
  const algo = new oc.HLRBRep_Algo();
  const proj = new oc.HLRAlgo_Projector(camera.wrapped);
  algo.Add(shape.wrapped, 0);
  algo.Projector(proj);
  algo.Update();
  return {
    outlines() {
      const to = new oc.HLRBRep_HLRToShape(algo);
      const c = to.OutLineVCompound3d();
      to.delete();
      if (c.IsNull()) {
        c.delete();
        return [];
      }
      const whole = r.cast(c as never) as unknown as { edges: r.Edge[]; delete(): void };
      const l = whole.edges;
      whole.delete();
      for (const e of l) oc.BRepLib.BuildCurves3d(e.wrapped);
      return l;
    },
    project() {
      const make = oc.HLRBRep_Algo;
      // připravený výpočet: přidání tělesa, směr a příprava už proběhly
      const ready = { $$: null, Hide: () => algo.Hide(), Add() {}, Projector() {}, Update() {}, delete() {} };
      const toShape = oc.HLRBRep_HLRToShape;
      oc.HLRBRep_Algo = function () {
        return ready;
      } as unknown as OC["HLRBRep_Algo"];
      oc.HLRBRep_HLRToShape = function (a: unknown) {
        return new toShape(a === ready ? algo : a);
      } as unknown as OC["HLRBRep_HLRToShape"];
      try {
        return r.drawProjection(shape, camera);
      } finally {
        oc.HLRBRep_Algo = make;
        oc.HLRBRep_HLRToShape = toShape;
      }
    },
    free() {
      proj.delete();
      algo.delete();
    },
  };
}
