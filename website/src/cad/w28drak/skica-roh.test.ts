import { describe, expect, it } from "vitest";
import { planeLabel } from "../defaults";
import { cornerEdit, shapeCorner } from "../sketch-tools";
import { solveSketch } from "../sketch-solver";
import type { SketchConstraint, SketchEntity } from "../types";

// LT28-20: chyby nalezené při stavbě okna trupu klikáním
describe("zaoblení rohu tvaru zadaného souřadnicemi", () => {
  const poly: SketchEntity = { id: "p", type: "polyline", closed: true, points: [[110, -180], [360, -180], [360, 180], [110, 180]] };
  const fix = poly.points.map((v, i): SketchConstraint => ({ id: `f${i}`, type: "fixed", refs: [{ e: "p", k: `p${i}` }], value: v }));

  it("roh lomené čáry se zaoblí jedním kliknutím a ukotvení ho nevrátí zpátky", () => {
    const s = shapeCorner([poly], fix, "p", [112, -178])!;
    const r = cornerEdit(s.entities, s.constraints, s.id1, s.id2, "fillet", 112, true)!;
    const done = solveSketch(r.entities, r.constraints, []);
    expect(done.ok).toBe(true);
    const arc = done.entities.find((e) => e.type === "arc") as Extract<SketchEntity, { type: "arc" }>;
    const ends = [arc.a, arc.c].sort((a, b) => a[0] - b[0]);
    expect(ends[0][0]).toBeCloseTo(110, 3);
    expect(ends[0][1]).toBeCloseTo(-68, 3);
    expect(ends[1][0]).toBeCloseTo(222, 3);
    expect(ends[1][1]).toBeCloseTo(-180, 3);
  });

  it("obdélník taky, kružnice ne", () => {
    const rect: SketchEntity = { id: "r", type: "rect", cx: 20, cy: 10, w: 40, h: 20, r: 0, angle: 0 };
    expect(shapeCorner([rect], [], "r", [40, 20])).not.toBeNull();
    expect(shapeCorner([{ id: "c", type: "circle", cx: 0, cy: 0, r: 5 }], [], "c", [5, 0])).toBeNull();
  });

  it("záporné odsazení roviny se píše se znaménkem minus", () => {
    expect(planeLabel({ kind: "base", name: "XZ", offset: -2950 })).toBe("XZ − 2950 mm");
  });
});
