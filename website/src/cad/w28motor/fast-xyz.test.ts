import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import { meshShape } from "../fastbool";
import { geometryPrint } from "../w25step19/exact-cache";
import { testKit } from "../w26vykres/testkit";
import { splineMass } from "./spline-mass";
import { xyzReader } from "./fast-xyz";

/** VE28-13: souřadnice se čtou rovnou z paměti jádra – stejné hodnoty, i po zvětšení paměti */
describe("rychlé čtení bodů jádra", () => {
  beforeAll(async () => void (await testKit()), 120_000);
  type P = { X(): number; Y(): number; Z(): number; delete(): void };
  const kernel = () => r.getOC() as unknown as { gp_Pnt: new (...a: number[]) => P; gp_Vec: new (...a: number[]) => P; NCollection_Array1_double: new (a: number, b: number) => { delete(): void }; wasmMemory: { buffer: ArrayBuffer } };

  it("dá totéž jako X(), Y(), Z() a nevolá je", () => {
    const o = kernel();
    const read = xyzReader();
    for (const K of [o.gp_Pnt, o.gp_Vec])
      for (const v of [[0, -0, 1e-300], [1.1, -2.2, 3.3], [1e9, Math.PI, -Math.E]]) {
        const p = new K(...v);
        const same = [p.X(), p.Y(), p.Z()];
        Object.defineProperty(p, "X", { value: () => { throw new Error("pomalá cesta"); } });
        expect(read(p)).toEqual(same);
        p.delete();
      }
  });

  it("platí i po zvětšení paměti jádra", () => {
    const o = kernel();
    const read = xyzReader();
    const p = new o.gp_Pnt(4, 5, 6);
    const size = o.wasmMemory.buffer.byteLength;
    const big = Array.from({ length: 6 }, () => new o.NCollection_Array1_double(1, 8_000_000)); // 6 × 64 MB
    expect(o.wasmMemory.buffer.byteLength).toBeGreaterThan(size);
    expect(read(p)).toEqual([4, 5, 6]);
    big.forEach((x) => x.delete());
    p.delete();
  });

  it("objem vysunutého hladkého profilu a skříně s otvory sedí na nezávislý výpočet", () => {
    const pts: [number, number][] = Array.from({ length: 24 }, (_, i) => [30 * Math.cos((i * Math.PI) / 12) + 3 * Math.cos(i), 12 * Math.sin((i * Math.PI) / 12)]);
    const pen = () => r.drawPointsInterpolation(pts, { tolerance: 1e-4 }, { closeShape: true }).sketchOnPlane("XY", 7) as r.Sketch;
    const a = splineMass(pen().extrude(30) as r.Shape3D, true)!;
    const flat = splineMass(pen().face(), true)!;
    expect(a.volume / 30).toBeCloseTo(flat.area, 7);
    expect(a.com[2]).toBeCloseTo(22, 9);
    expect(a.com[0]).toBeCloseTo((flat.com[0] * 4) / 3, 9); // u samotné plochy jde o těžiště jehlanu z počátku

    // válec s dírou napříč: objem průniku dvou válců Ø40 a Ø10 numericky
    const pipe = r.makeCylinder(20, 80, [5, -3, 2]).cut(r.makeCylinder(5, 100, [-45, -3, 40], [1, 0, 0])) as r.Shape3D;
    const n = 200_000;
    let hole = 0;
    for (let i = 0; i < n; i++) {
      const y = 5 * Math.sin((Math.PI * (i + 0.5)) / n - Math.PI / 2);
      hole += 4 * Math.sqrt(400 - y * y) * (25 - y * y) * (Math.PI / n);
    }
    const m = splineMass(pipe, true)!;
    expect(m.volume).toBeCloseTo(Math.PI * 400 * 80 - hole, 3);
    expect(m.com[0]).toBeCloseTo(5, 7);
    expect(m.com[1]).toBeCloseTo(-3, 7);
    // posunutí dvojnásobně velké souřadnice nesmí změnit setrvačnost k těžišti
    const far = splineMass(pipe.clone().translate(1500, -900, 700) as r.Shape3D, true)!;
    far.inertia.I.forEach((x, i) => expect(Math.abs(x - m.inertia.I[i])).toBeLessThan(1e-6 * m.inertia.I[0]));
  });

  it("otisk tělesa je stejný před sítí i po ní, jiná geometrie má jiný", () => {
    const body = () => r.makeBox([0, 0, 0], [10, 20, 30]).cut(r.makeCylinder(3, 30, [5, 5, 0])) as r.Shape3D;
    const s = body();
    const before = geometryPrint(s);
    meshShape(s as never);
    expect(geometryPrint(s)).toBe(before);
    expect(geometryPrint(r.makeBox([0, 0, 0], [10, 20, 30]).cut(r.makeCylinder(3.001, 30, [5, 5, 0])) as r.Shape3D)).not.toBe(before);
  });
});
