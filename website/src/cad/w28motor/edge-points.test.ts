import { beforeAll, describe, expect, it, vi } from "vitest";
import * as r from "replicad";
import { testKit } from "../w26vykres/testkit";
import { edgePoints, edgeReader, edgeSteps } from "./edge-points";

/** MO28-55: body hran se čtou přes jediný adaptér a hned se uvolní; hodnoty jsou stejné jako z replicadu */
describe("body hrany bez hromadění paměti", () => {
  beforeAll(async () => void (await testKit()), 120_000);

  it("dá stejné body jako pointAt na přímce, kružnici i křivce", () => {
    const body = r.makeCylinder(10, 30, [1, 2, 3], [0, 0.6, 0.8]) as unknown as r.Shape3D;
    const curve = r.makeBSplineApproximation([[0, 0, 0], [5, 8, 1], [12, 3, 4], [20, 9, 2]]);
    for (const e of [...body.edges, curve]) {
      const own = edgeSteps(e, 7);
      expect(own).toHaveLength(8);
      own.forEach((q, i) => {
        const p = e.pointAt(i / 7);
        [p.x, p.y, p.z].forEach((v, k) => expect(q[k]).toBeCloseTo(v, 10));
      });
    }
  });

  it("na tisíc bodů založí jeden adaptér a uvolní ho i při chybě", () => {
    const oc = r.getOC() as unknown as { BRepAdaptor_Curve: new (e: unknown) => { delete(): void } };
    const e = (r.makeCylinder(5, 5) as unknown as r.Shape3D).edges[0];
    const real = oc.BRepAdaptor_Curve;
    const freed = vi.fn();
    let made = 0;
    oc.BRepAdaptor_Curve = function (x: unknown) {
      made++;
      const c = new real(x);
      const del = c.delete.bind(c);
      c.delete = () => (freed(), del());
      return c;
    } as never;
    try {
      edgeSteps(e, 1000);
      expect(() => edgePoints(e, { map: () => { throw new Error("x"); } } as never)).toThrow("x");
      const c = edgeReader(e);
      c.free();
      c.free();
    } finally {
      oc.BRepAdaptor_Curve = real;
    }
    expect(made).toBe(3);
    expect(freed).toHaveBeenCalledTimes(3);
  });
});
