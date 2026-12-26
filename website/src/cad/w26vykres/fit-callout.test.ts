/** Vlna 26 (N22-10, V26-05): popis díry s uložením – úchylky na polici, šipka nejde přes díru, vlastní drsnost díry po `výkres auto`. */
import { describe, expect, it } from "vitest";
import { annotationGeometry } from "../drawing";
import type { DrawingAnnotation } from "../types";
import { toleratedDia } from "./proposals";
import { testKit } from "./testkit";

const PLATE = ['nový díl "Deska T"', "kvádr 120 80 15", "díra 12 skrz v 20 20", "díra 10 skrz v 60 40", "díra 8 hloubka 10 v 100 20", "materiál 1.0570", "výkres auto", "výkres tolerance Ø12 H7", "výkres tolerance Ø10 H7", "výkres tolerance Ø8 H7"];
const view = { key: "top", px: 0, py: 0, s: 1, x0: 0, y0: 0, w: 100, h: 100 } as never;

describe("w26 popis díry s uložením", () => {
  it("úchylky leží na polici za textem, text vlevo od zlomu jim ustoupí", () => {
    for (const at of [[60, 20], [20, 20]] as [number, number][]) {
      const a = { id: "c", type: "callout", view: "top", tip: [40, 40], at, lines: ["Ø10 skrz"], tol: "H7" } as DrawingAnnotation;
      const g = annotationGeometry({ views: [view], scaleValue: 1 }, [a]);
      const shelf = g.polys.find((p) => !p.fill && p.pts.length === 3)!.pts;
      const [lo, hi] = [Math.min(shelf[1][0], shelf[2][0]), Math.max(shelf[1][0], shelf[2][0])];
      const dev = g.texts.filter((t) => t.size === 2.2);
      expect(dev.map((t) => t.s)).toEqual(["+0,015", "0"]);
      for (const t of dev) expect(t.anchor === "start" && t.x > lo && t.x + 6.5 < hi, `${at} ${t.x} ${lo}–${hi}`).toBe(true);
    }
  });
  it("tolerance popisu zadaná příkazem nebo tlačítkem Tol. žádá vlastní drsnost", () => {
    expect(toleratedDia({ id: "c", type: "callout", view: "top", tip: [0, 0], at: [1, 1], lines: ["2× Ø10 skrz"], tol: "H7" } as DrawingAnnotation, undefined)).toEqual({ tol: { kind: "fit", code: "H7" }, d: 10 });
  });
  it("po tolerancích list bez překryvu, šipka z vnější strany díry; výkres auto dá každé díře drsnost na místě podle normy", async () => {
    const x = await (await testKit())([...PLATE, "výkres hodnocení", "výkres auto", "výkres hodnocení"]);
    const anns = x.doc.drawings![0].annotations;
    const holes = anns.filter((a) => a.type === "callout");
    expect(holes.length).toBe(3);
    expect(x.txt).not.toMatch(/drawing\.overlap/);
    const C: Record<string, [number, number]> = { "12": [20, -20], "10": [60, -40], "8": [100, -20] };
    for (const a of holes) {
      if (a.type !== "callout") continue;
      const c = C[/Ø(\d+)/.exec(a.lines[0])![1]];
      expect((a.at[0] - a.tip[0]) * (a.tip[0] - c[0]) + (a.at[1] - a.tip[1]) * (a.tip[1] - c[1]), a.lines[0]).toBeGreaterThan(0);
    }
    expect(anns.filter((a) => a.type === "roughness").length).toBe(3);
    expect(x.txt.split("výkres auto").pop()).not.toMatch(/značka drsnosti nestojí|bez vlastní drsnosti: [123] z 3/);
  }, 200_000);
});
