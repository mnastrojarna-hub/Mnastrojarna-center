import { describe, expect, it } from "vitest";
import type { DrawingResult } from "../drawing";
import type { DrawingAnnotation, DrawingDoc } from "../types";
import type { Score } from "../w26vykres/score";
import { overlapsAll, fullOverlaps } from "../w26vykres/frame-gap";
import { afterAuto, autoMade } from "./after-auto";

const view = { key: "front", label: "", px: 100, py: 100, s: 1, x0: 0, y0: 0, w: 100, h: 50, ents: [] };
const res = (x: Record<string, unknown> = {}) => ({ sheet: { name: "A3", w: 420, h: 297 }, frameRect: { x: 10, y: 10, w: 400, h: 277 }, polys: [], texts: [], views: [view], scaleValue: 1, ...x }) as unknown as DrawingResult;
const score = (tag: "tight" | "overlap" | undefined) => ({ total: 90, losses: [{ key: "details", pts: 4, text: "ztráta", fix: "výkres auto", tag }] }) as unknown as Score;
const dim = (x: Record<string, unknown>) => ({ type: "dim", view: "front", kind: "horizontal", offset: 10, ...x }) as unknown as DrawingAnnotation;

describe("MO28-64: rada po výkres auto", () => {
  it("nahuštěnou kótu pošle do detailu konkrétními příkazy", () => {
    const s = afterAuto(score("tight"), { res: res(), o: {}, view: () => "přední", anns: [dim({ id: "a", a: [0, 0], b: [100, 0] }), dim({ id: "b", a: [40, 20], b: [42, 20] })] });
    expect(s.losses[0].fix).toBe("výkres detail přední v 41 -20 poloměr 3.2 měřítko 5:1 · výkres kóta vodorovně pohled detail A 40 -20 42 -20 · výkres smazat a2");
  });
  it("žádná rada není tentýž příkaz, ani když MCAD nic lepšího nezná", () => {
    for (const t of ["tight", "overlap", undefined] as const) expect(afterAuto(score(t), { res: res(), o: {}, view: () => "přední", anns: [] }).losses[0].fix).not.toMatch(/^výkres auto$/);
  });
  it("platí jen pro list beze změny od výkres auto", () => {
    const s = { id: "s1", options: {}, annotations: [] } as unknown as DrawingDoc;
    expect(autoMade({ features: [] }, s, false)).toBe(false);
    expect(autoMade({ features: [] }, s, true)).toBe(true);
    expect(autoMade({ features: [] }, s, false)).toBe(true);
    expect(autoMade({ features: [] }, { ...s, options: { sheet: "A2" } }, false)).toBe(false);
  });
});

describe("MO28-63: jeden počet překryvů", () => {
  it("písmeno řezu, kterým vede čára kóty, je překryv i s místem a popisem", () => {
    const r = res({ texts: [{ x: 50, y: 50, s: "A", size: 5, bold: true, layer: "text" }], polys: [{ layer: "dim", u: "dim:k1", pts: [[20, 48], [90, 48]] }] });
    const o = fullOverlaps(r);
    expect(o.total).toBe(1);
    expect(o.hits[0]).toMatchObject({ kind: "text-dim", what: "„A“ × čára kóty k1" });
    expect(overlapsAll(r)).toBe(o.total);
  });
});
