/** QA3-U19: úprava řídicích bodů (CV) ořezané plochy ořez zachová (znovu oříznuto původními hranicemi v uv). */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { cvEdit } from "../surf-a";
import { exactCheck } from "../check";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({ locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"), print: () => undefined, printErr: () => undefined });
  r.setOC(oc as never);
}, 60_000);

const plateWithHole = (): r.Face => {
  const solid = (r.drawRectangle(100, 60).cut(r.drawCircle(10)).sketchOnPlane("XY") as unknown as { extrude(h: number): r.Shape3D }).extrude(2);
  return solid.faces.find((f) => f.geomType === "PLANE" && Math.abs(f.center.z) < 1e-6)!;
};

describe("QA3-U19 CV úprava ořezané plochy", () => {
  it("rovinná deska s otvorem: posun rohového CV zachová otvor a obrys, stěna je přesně platná", () => {
    const face = plateWithHole();
    expect(face.clone().innerWires().length).toBe(1);
    const a0 = r.measureArea(face);
    const res = cvEdit(face, [{ i: 2, j: 2, d: [0, 0, 5] }], [], null);
    expect(res.retrimmed).toBe(true);
    expect(res.face.clone().innerWires().length).toBe(1);
    const a1 = r.measureArea(res.face);
    // plocha se jen mírně zvlní (roh nahoru o 5 mm) – otvor zůstal, takže plocha je blízko původní, ne celý obdélník
    expect(a1).toBeGreaterThan(a0);
    expect(a1).toBeLessThan(6000);
    expect(exactCheck(res.face).valid).toBe(true);
    const bb = res.face.boundingBox;
    expect(bb.bounds[1][2]).toBeGreaterThan(4);
    // druhá úprava – stěna je už B-spline s ořezem: ořez zůstane i tentokrát
    const again = cvEdit(res.face, [{ i: 1, j: 1, d: [0, 0, -4] }], [], null);
    expect(again.retrimmed).toBe(true);
    expect(again.face.clone().innerWires().length).toBe(1);
    expect(exactCheck(again.face).valid).toBe(true);
  });
  it("zjemnění sítě (přesné) ořez také zachová; neořezaná plocha zůstane bez ořezu", () => {
    const face = plateWithHole();
    const res = cvEdit(face, [{ i: 1, j: 1, d: [0, 0, 3] }], [], [5, 5]);
    expect(res.retrimmed).toBe(true);
    expect(res.face.clone().innerWires().length).toBe(1);
    expect(exactCheck(res.face).valid).toBe(true);
    const plain = (r.drawRectangle(50, 50).sketchOnPlane("XY") as r.Sketch).face();
    const p = cvEdit(plain, [{ i: 1, j: 1, d: [0, 0, 3] }], [], null);
    expect(p.retrimmed).toBe(false);
  });
});
