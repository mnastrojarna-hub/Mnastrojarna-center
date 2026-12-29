/** MO28-54: hodnota úhlové kóty, která padla na cizí kótu, i její oblouk se odsune podél oblouku nebo na jiný poloměr (dřív zůstala ležet a list byl PRACOVNÍ). */
import { beforeAll, describe, expect, it } from "vitest";
import { withAnnotations, type DrawingResult } from "../drawing";
import { sheetMeta, sheetOptions } from "../drawing-agent";
import type { DrawingAnnotation } from "../types";
import { overlapsAll } from "../w26vykres/frame-gap";
import { testKit } from "../w26vykres/testkit";
import { clearHits } from "../w27vykres/clear-hits";

let run: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => void (run = await testKit()), 120_000);

describe("odsouvání úhlových kót", () => {
  it("úhel přeťatý ručně umístěnou kótou se uvolní, změřený úhel i ruční kóta zůstanou", async () => {
    const r = await run(['nový díl "Deska"', "materiál S355", "kvádr 200 200 10", "výkres A2 měřítko 1:1 pohledy horní"]);
    const doc = r.ws.present();
    const s = doc.drawings![0];
    const res = (await run.kernel.drawing(doc, sheetMeta(doc, s, 0), sheetOptions(s))) as DrawingResult;
    const anns = [
      { id: "v", type: "dim", kind: "vertical", view: "top", a: [0, -20], b: [0, 60], offset: 37, placed: "user" },
      { id: "u", type: "dim", kind: "angle", view: "top", a: [0, 0], b: [90, 0], a2: [0, 0], b2: [45, 90 * Math.sin(Math.PI / 3)], ang: 60, offset: 40 },
    ] as unknown as DrawingAnnotation[];
    expect(overlapsAll(withAnnotations(res, anns))).toBeGreaterThan(0);
    const out = clearHits(res, anns);
    expect(overlapsAll(withAnnotations(res, out))).toBe(0);
    expect(out[0]).toEqual(anns[0]);
    expect(out[1]).toMatchObject({ kind: "angle", ang: 60, a: [0, 0], b: [90, 0] });
  }, 120_000);
});
