/** MO28-13: křivka skici je jedna hladká hrana, a tedy jedna plocha; starší projekty beze změny. */
import { describe, expect, it } from "vitest";
import { curvePoints, polygonArea, shapeSegs } from "../sketch";
import type { SplineEnt } from "../spline-tangent";
import { loopParts, smoothCurve, smoothPoles, type LoopPart } from "./smooth-curve";
import type { Vec2 } from "../types";
import { volumeOf } from "./spline-mass";
import { buildDoc } from "../build";
import type { KernelApi } from "../engine/kernel";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { hostOf, realKernel } from "../w26drobnosti/real-run";

const P: Vec2[] = [[0, 0], [12, 7], [30, 9], [55, 4], [80, 0]];
const spl = (o: Partial<SplineEnt> = {}): SplineEnt => ({ id: "s", type: "spline", points: P, closed: false, smooth: true, ...o });

describe("křivka skici (MO28-13)", () => {
  it.each([
    ["otevřená", spl()],
    ["uzavřená", spl({ closed: true, points: [[0, 0], [30, -8], [60, 0], [40, 20], [12, 18]] })],
    ["s tečnami", spl({ tangents: [90, null, null, null, 0] })],
  ])("má přesně tvar náhledu ze skicáře – %s", (_n, e) => {
    const c = smoothCurve(e, 1)!;
    const per = 12;
    const want = curvePoints(e, per);
    for (let i = 0; i + 1 < c.p.length; i++)
      for (let k = 0; k < per; k++) {
        const u = k / per;
        const h = c.t[i + 1] - c.t[i];
        const f = [0, 1].map((q) => (2 * u ** 3 - 3 * u ** 2 + 1) * c.p[i][q] + (u ** 3 - 2 * u ** 2 + u) * h * c.m[i][q] + (-2 * u ** 3 + 3 * u ** 2) * c.p[i + 1][q] + (u ** 3 - u ** 2) * h * c.m[i + 1][q]);
        expect(Math.hypot(f[0] - want[i * per + k][0], f[1] - want[i * per + k][1])).toBeLessThan(1e-9);
      }
  });

  it("obrys začínající uprostřed křivky i jdoucí pozpátku dá jednu křivku; bez značky zůstanou oblouky", () => {
    const s = shapeSegs(spl())!;
    const line = { kind: "line" as const, a: P[4], b: P[0] };
    const curves = (x: LoopPart[]) => x.filter((p) => "curve" in p).length;
    expect(loopParts([...s, line]).length).toBe(2);
    const rot = loopParts([...s.slice(5), line, ...s.slice(0, 5)]);
    expect([rot.length, curves(rot)]).toEqual([2, 1]);
    const back = loopParts([...s].reverse().map((x) => ({ ...x, a: x.b, b: x.a })).concat({ ...line, a: P[0], b: P[4] } as never));
    expect(back[0]).toMatchObject({ back: true, a: P[4], b: P[0] });
    expect(smoothPoles((back[0] as unknown as { curve: never }).curve, true).poles[0]).toEqual(P[4]);
    expect(curves(loopParts([...shapeSegs(spl({ smooth: undefined }))!, line]))).toBe(0);
  });

  it("těleso má na křivce jednu plochu, objem sedí a starší projekt se staví z oblouků dál", async () => {
    const kernel = await realKernel();
    const ws = new MemoryWorkspace();
    await runScript(ws, 'nový díl "Profil"\nskica XY: spline 0 0 12 7 30 9 55 4 80 0; čára 80 0 80 -10 0 -10 0 0\nvysunout 20', hostOf(kernel as unknown as KernelApi));
    const doc = ws.present();
    const now = await buildDoc(doc);
    const old = await buildDoc({ ...doc, features: doc.features.map((f) => (f.type === "sketch" ? { ...f, entities: f.entities.map((e) => (e.type === "spline" ? { ...e, smooth: undefined } : e)) } : f)) });
    const n = (q: typeof now) => q.body!.faces.length;
    expect([n(now), n(old)]).toEqual([6, 5 + 24]);
    // přesný obsah pod křivkou × výška; řetěz oblouků ho jen přibližoval
    const exact = 20 * Math.abs(polygonArea([...curvePoints(spl(), 400), [80, -10], [0, -10]]));
    expect(Math.abs(volumeOf(now.body!) / exact - 1)).toBeLessThan(1e-6);
    expect(Math.abs(volumeOf(old.body!) / exact - 1)).toBeLessThan(2e-2);
  }, 120_000);
});
