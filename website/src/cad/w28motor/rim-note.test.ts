/** MO28-52, MO28-53: kóta přes poznámku nad razítkem je překryv; zabroušená špička lopatky je v pohledu oblouk s R. */
import * as r from "replicad";
import { describe, expect, it } from "vitest";
import type { DrawingResult } from "../drawing";
import { sheetOverlaps } from "../drawing-overlaps";
import { realKernel } from "../w26drobnosti/real-run";
import { meshHide } from "./mesh-hide";

describe("výkres lopatky", () => {
  it("čára kóty přes poznámku nad razítkem se hlásí, vedle ní ne", () => {
    const sheet = (x: number) =>
      ({
        polys: [{ pts: [[x, 180], [x, 199]], layer: "dim", u: "dim:k1" }],
        texts: [{ x: 100, y: 198, s: "Tvar dle 3D modelu · List 1/1", size: 2.5, anchor: "start" }],
        tables: [{ kind: "title", x: 100, y: 200, w: 180, h: 50 }],
        balloons: [],
        frameRect: { x: 10, y: 10, w: 277, h: 190 },
      }) as unknown as DrawingResult;
    expect(sheetOverlaps(sheet(110)).byKind["text-dim"]).toBe(1);
    expect(sheetOverlaps(sheet(170)).total).toBe(0);
  });

  it("hrana volné plochy na válci viděném v ose je jeden oblouk přesného poloměru", { timeout: 60_000 }, async () => {
    await realKernel();
    const wing = r.draw([-30, -6]).threePointsArcTo([30, 12], [0, 6]).lineTo([31, 8]).threePointsArcTo([-30, -10], [0, 1]).close().sketchOnPlane("XY", 50).extrude(80) as unknown as r.Solid;
    // válec R100 kolem osy X zabrousí špičku
    const tip = wing.intersect(r.makeCylinder(100, 200, [-100, 0, 0], [1, 0, 0]) as never) as unknown as r.Shape3D;
    const p = meshHide(tip, { d: [1, 0, 0], x: [0, 1, 0] });
    const arcs = p.visible.flatMap((s) => [...s.matchAll(/A\s*([\d.]+)/g)].map((m) => Number(m[1])));
    // obvod špičky běží tam a zpět po téže kružnici – dřív lomené čáry bez poloměru
    expect(arcs.length).toBeGreaterThan(0);
    for (const x of arcs) expect(x).toBeCloseTo(100, 6);
  });
});
