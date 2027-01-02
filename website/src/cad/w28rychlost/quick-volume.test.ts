import * as r from "replicad";
import { expect, it } from "vitest";
import { testKit } from "../w26vykres/testkit";
import { interpolateCurve } from "../spline-occ";
import type { Vec3 } from "../types";
import { markOf, splineMass } from "../w28motor/spline-mass";
import { quickVolume } from "./quick-volume";

it("VE28-13: těleso se měří jednou, řada děr dá přesný objem", async () => {
  const run = await testKit();
  const box = r.makeBaseBox(20, 10, 5) as unknown as r.Shape3D;
  expect(quickVolume(box)).toBeCloseTo(1000, 6);
  expect(quickVolume(box)).toBe(quickVolume(box));
  const cut = box.clone().cut(r.makeCylinder(2, 20, [0, 0, -5], [0, 0, 1]) as unknown as r.Shape3D);
  expect(quickVolume(cut)).toBeCloseTo(1000 - Math.PI * 4 * 5, 3);

  const { r: res, ws, errors } = await run(['nový díl "Deska"', "kvádr 100 60 20", "díra 6 skrz v 20 20", "díra 6 skrz v 50 20", "díra 8 hloubka 10 dno ploché v 80 20", "díra 20 skrz v 50 45"]);
  expect(errors).toEqual([]);
  expect(res.entries.length).toBeGreaterThan(0);
  const b = await run.kernel.build(ws.listDocs()[0].doc, "normal" as never);
  expect(b.metrics!.valid).toBe(true);
  expect(b.metrics!.volume).toBeCloseTo(120000 - Math.PI * (2 * 9 * 20 + 16 * 10 + 100 * 20), 1);
}, 60_000);

it("MO28-02: objem lopatky z hladké křivky je přesný – „Přidat“ se ve stromu nehlásí jako úběr", async () => {
  await testKit();
  const T = (x: number) => 60 * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
  const pts = Array.from({ length: 30 }, (_, i): Vec3 => {
    const a = (2 * Math.PI * i) / 30;
    const x = (1 + Math.cos(a)) / 2;
    return [100 * x, T(x) * Math.sign(Math.sin(a) + 1e-12) + 8 * Math.sin(Math.PI * x), 0];
  });
  const face = r.makeFace(r.assembleWire([interpolateCurve(pts, { periodic: true }).edge]));
  const blade = r.basicFaceExtrusion(face, new r.Vector([0, 0, 20])) as r.Shape3D;
  const longer = r.basicFaceExtrusion(face, new r.Vector([0, 0, 40])) as r.Shape3D;
  // jádro samo měří tentýž tvar jinak – bez opravy by se rozdíl dvou stavů počítal z těchto čísel
  expect(Math.abs(r.measureVolume(blade) / quickVolume(blade) - 1)).toBeGreaterThan(0.01);
  expect(quickVolume(longer) / quickVolume(blade)).toBeCloseTo(2, 6);
  const drilled = blade.clone().cut(r.makeCylinder(2, 40, [40, 8, -5], [0, 0, 1]));
  expect(quickVolume(blade) - quickVolume(drilled)).toBeCloseTo(Math.PI * 4 * 20, 3);
}, 60_000);

it("3470b995: deska se stovkou děr si sečtené plochy pamatuje; jiná díra nebo poloha je jiná plocha", async () => {
  await testKit();
  const oc = r.getOC() as never;
  const plate = (n: number, last = 2, x0 = 0) => {
    let s = r.makeBaseBox(200, 40, 10).translate([x0, 0, 0]) as r.Shape3D;
    for (let i = 0; i < n; i++) s = s.cut(r.makeCylinder(i === n - 1 ? last : 2, 20, [x0 - 90 + i * 15, 0, -5], [0, 0, 1]) as never) as r.Shape3D;
    return s;
  };
  const marks = (s: r.Shape3D) => s.faces.map((f) => markOf(oc, f.wrapped)).filter((m) => m !== null);
  const text = (s: r.Shape3D) => marks(s).map((m) => `${m!.key}:${[...m!.mark].join()}`).sort();
  expect(marks(plate(3))).toHaveLength(0); // pár hran se spočítá rovnou
  const [a, same, wider, moved] = [plate(12), plate(12), plate(12, 3), plate(12, 2, 5)];
  expect(text(a)).toHaveLength(2); // horní a dolní plocha
  expect(text(same)).toEqual(text(a));
  for (const other of [wider, moved]) expect(text(other).some((t) => text(a).includes(t))).toBe(false);
  const want = (rest: number) => 200 * 40 * 10 - Math.PI * 10 * (11 * 4 + rest * rest);
  for (const [s, rest] of [[a, 2], [same, 2], [wider, 3], [moved, 2]] as const) expect(splineMass(s, true)!.volume).toBeCloseTo(want(rest), 6);
  expect(splineMass(moved, true)!.com[0]).toBeCloseTo(splineMass(a, true)!.com[0] + 5, 8);
}, 60_000);
