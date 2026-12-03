import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { apply3, rotMatrix } from "./assembly";
import { compareShapes, placeShape } from "./compare";
import { alignText } from "./compare-report";
import { fitPairs } from "./geo-pick";
import type { Vec3 } from "./types";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 60_000);

describe("QA3-U44 – zarovnání reference podle 3 párů bodů (obecné natočení)", () => {
  it("reference natočená o 30° / 12° a posunutá: 3 páry rohů → rozdíl objemů ≈ 0", () => {
    const model = r.makeBaseBox(40, 30, 10).translate([20, 15, 0]) as r.Shape3D; // [0;40] × [0;30] × [0;10]
    // reference = model natočený a posunutý (jako import ze souboru v cizí poloze)
    const ref = model.clone().rotate(30, [0, 0, 0], [0, 0, 1]).rotate(12, [0, 0, 0], [1, 0, 0]).translate([100, -20, 7]) as r.Shape3D;
    const corners: Vec3[] = [[0, 0, 0], [40, 0, 0], [0, 30, 10]];
    // kde tytéž rohy leží na referenci: x → Rx(12)·Rz(30)·x + t (pořadí otočení jako výše)
    const Rz = rotMatrix([0, 0, 30]);
    const Rx = rotMatrix([12, 0, 0]);
    const onRef = corners.map((p) => apply3(Rx, apply3(Rz, p)).map((v, i) => v + [100, -20, 7][i]) as Vec3);
    // páry reference → model (reference se přikládá na model)
    const fit = fitPairs(onRef, corners);
    if ("error" in fit) throw new Error(fit.error);
    expect(fit.maxErr).toBeLessThan(1e-6);
    const c = compareShapes(model, ref, { align: { mode: "points", matrix: [...fit.R], translate: fit.t }, map: false });
    expect(c.extra!.volume + c.missing!.volume).toBeLessThan(0.05);
    expect(c.reference.volume).toBeCloseTo(12000, 3);
    expect(alignText(c)).toMatch(/3 bod/);
    // bez zarovnání je rozdíl celý objem
    const asIs = compareShapes(model, ref, { map: false });
    expect(asIs.extra!.volume).toBeGreaterThan(1000);
    // placeShape s obecnou maticí: roh reference padne na roh modelu
    const back = placeShape(ref, { rot: [0, 0, 0], m: [...fit.R], t: fit.t });
    const bb = back.boundingBox.bounds.flat().map((v) => Math.round(v * 1000) / 1000 + 0);
    expect(bb).toEqual([0, 0, 0, 40, 30, 10]);
  }, 60_000);
  it("chybí matice: srozumitelná chyba", () => {
    const m = r.makeBaseBox(10, 10, 10) as r.Shape3D;
    expect(() => compareShapes(m, m.clone() as r.Shape3D, { align: { mode: "points" }, map: false })).toThrow(/3 páry bodů/);
  });
});
