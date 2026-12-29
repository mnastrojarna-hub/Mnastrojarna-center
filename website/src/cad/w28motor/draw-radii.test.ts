import { describe, expect, it } from "vitest";
import { clearDims } from "../drawing-dims-clear";
import { dimSameMeaning } from "../drawing-dimdup";
import { annotationGeometry, type DrawingResult, type PlacedView } from "../drawing";
import type { DrawingAnnotation } from "../types";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { realKernel, runReal } from "../w26drobnosti/real-run";

const cam = { d: [0, 0, 1], x: [1, 0, 0] } as PlacedView["cam"];
const view = (x: Partial<PlacedView>) => ({ key: "top", name: "top", px: 100, py: 60, s: 0.5, x0: -100, y0: -20, w: 200, h: 40, cam, ents: [], axes: [], ...x }) as unknown as PlacedView;

describe("MO28-22/23: kóty velkých poloměrů", () => {
  it("kóta R na krátkém oblouku má odkaz u oblouku, i když nic nepřekrývá", () => {
    const h = Math.asin(100 / 1640);
    const arc = { t: "arc", c: [0, 1640], r: 1640, a0: -Math.PI / 2 - h, da: 2 * h };
    const res = { views: [view({ ents: [arc] as unknown as PlacedView["ents"] })], polys: [], texts: [], balloons: [], tables: [], scaleValue: 0.5, frameRect: [10, 10, 584, 410] } as unknown as DrawingResult;
    const far = { id: "r", view: "top", type: "dim", kind: "radius", c: [0, 1640], r: 1640, ang: -150, offset: 8 } as unknown as DrawingAnnotation;
    const { anns, moved } = clearDims(res, [far], ["r"]);
    expect(moved).toHaveLength(1);
    const pts = annotationGeometry(res, anns).polys.flatMap((p) => p.pts);
    for (const [x, y] of pts) {
      expect(x).toBeGreaterThan(80);
      expect(x).toBeLessThan(280);
      expect(y).toBeGreaterThan(20);
      expect(y).toBeLessThan(120);
    }
  });

  it("Ø726 a Ø726,8 na soustředných kružnicích nejsou duplicita", () => {
    const circle = (r: number) => ({ t: "arc", c: [0, 0], r, a0: 0, da: 2 * Math.PI });
    const v = view({ x0: -420, y0: -420, w: 840, h: 840, ents: [circle(363), circle(363.4), circle(420)] as unknown as PlacedView["ents"] });
    const at = (d: number, deg: number) => [(d / 2) * Math.cos(deg), (d / 2) * Math.sin(deg)];
    const call = (id: string, d: number, t: string) => ({ id, view: "top", type: "callout", tip: at(d, 0.8), at: at(d + 60, 0.8), lines: [t] }) as unknown as DrawingAnnotation;
    const big = call("b", 726.8, "Ø726,8");
    expect(dimSameMeaning([v], [call("a", 726, "Ø726")], big)).toHaveLength(0);
    expect(dimSameMeaning([v], [call("c", 726.8, "Ø726,8")], big)).toHaveLength(1);
  });
});

describe("MO28-24/25: díl s hladkou plochou", () => {
  it("přidaný blok k hladkému válci nemá falešné varování o objemu", async () => {
    await realKernel();
    const pts = (n: number) => Array.from({ length: n }, (_, i) => { const a = (2 * Math.PI * i) / n; const r = 60 + 25 * Math.cos(3 * a); return `${(2 * r * Math.cos(a)).toFixed(3)} ${(r * Math.sin(a)).toFixed(3)}`; }).join(" ");
    const rep = JSON.stringify(await runReal(['nový díl "H"', `skica XY: spline ${pts(18)} uzavřít`, `skica XY odsazení 400: spline ${pts(18)} uzavřít`, 'šablonovat "Skica 1" "Skica 2"', "kvádr 40 40 12 v 0 0 395"].join("\n"), {}, new MemoryWorkspace()));
    expect(rep).not.toContain("neodpovídá nástroji");
  }, 120_000);
});
