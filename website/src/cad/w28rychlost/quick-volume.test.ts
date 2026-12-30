import * as r from "replicad";
import { expect, it } from "vitest";
import { testKit } from "../w26vykres/testkit";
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
