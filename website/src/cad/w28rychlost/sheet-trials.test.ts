// MO28-105: zkušební listy automatického výkresu – co se počítá jednou, musí dát totéž co dosavadní výpočet.
import { describe, expect, it } from "vitest";
import { crossings, segsCross } from "../drawing-dims-layout";
import { OverlapProbe } from "../drawing-overlaps";
import { checkSheet, type CheckView } from "../dim-complete";
import type { PartGeom } from "../drawing-dims-geom";
import type { DrawingResult } from "../drawing";
import { emptyDoc, type CadDoc, type DrawingAnnotation, type Feature, type Vec2 } from "../types";
import { sheetTrials } from "./sheet-trials";

/** opakovatelná náhodná čísla 0…1 */
function random(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

describe("křížení odkazu s čarami pohledu", () => {
  it("počítá stejně jako segsCross, i na mřížce se společnými body", () => {
    const rnd = random(7);
    const at = (k: number): Vec2 => (k % 2 ? [Math.round(rnd() * 12), Math.round(rnd() * 12)] : [rnd() * 12, rnd() * 12]);
    const list = Array.from({ length: 400 }, (_, k): [Vec2, Vec2] => [at(k), at(k)]);
    const flat = Float64Array.from(list.flatMap(([p, q]) => [...p, ...q]));
    let all = 0;
    for (let k = 0; k < 60; k++) {
      const [p, q] = [at(k), at(k)];
      const want = list.filter(([a, b]) => segsCross(p, q, a, b)).length;
      all += want;
      expect(crossings(flat, p, q)).toBe(want);
      expect(crossings(flat, p, q, 5)).toBe(Math.min(5, want));
    }
    expect(all).toBeGreaterThan(500);
  });
});

describe("sonda překryvů nad stálým listem", () => {
  it("čáry poznámek zvlášť dají stejný počet jako jeden společný seznam", () => {
    const rnd = random(11);
    const p = (layer: string) => ({ layer, pts: [[rnd() * 100, rnd() * 100], [rnd() * 100, rnd() * 100]] });
    const polys = (n: number) => Array.from({ length: n }, (_, k) => p(["visible", "thin", "center", "dim", "hidden"][k % 5])) as unknown as DrawingResult["polys"];
    const [base, more] = [polys(20), polys(10)];
    const frameRect = { x: 0, y: 0, w: 100, h: 100 };
    const split = new OverlapProbe({ polys: base, texts: [], frameRect }, more);
    const whole = new OverlapProbe({ polys: [...base, ...more], texts: [], frameRect });
    const texts = Array.from({ length: 80 }, () => ({ s: "12,5", x: 5 + rnd() * 85, y: 5 + rnd() * 90, size: 3.5, u: "dim:t" })) as unknown as DrawingResult["texts"];
    const counts = texts.map((t) => split.textHits([t]));
    expect(counts).toEqual(texts.map((t) => whole.textHits([t])));
    expect(new Set(counts).size).toBe(2); // v ploše jsou volná i obsazená místa
  });
});

describe("rozvržení a návrhy kót jednoho dílu", () => {
  const sheet = (n = 1) => ({ polys: Array.from({ length: n }, () => ({})), texts: [] }) as unknown as DrawingResult;
  const plan = () => ({ smart: { annotations: [{ id: "a", type: "centerline", view: "top", a: [0, 0], b: [1, 0] } as DrawingAnnotation], report: { skipped: [] as string[] } }, pads: 3 });

  it("totéž rozvržení se počítá jednou, každý návrh má vlastní id a hlášení", () => {
    const part = {};
    let drawn = 0;
    let planned = 0;
    const ask = (head = "h", key = "k", opts = "o") =>
      sheetTrials(part, head).planned(key, () => (drawn++, sheet()), opts, () => (planned++, plan()));
    const one = ask();
    one.smart.report.skipped.push("něco");
    const two = ask();
    expect([drawn, planned]).toEqual([1, 1]);
    expect(two.d).toBe(one.d);
    expect(two.pads).toBe(3);
    expect(two.smart.report.skipped).toEqual([]);
    expect(two.smart.annotations[0].id).not.toBe(one.smart.annotations[0].id);
    ask("h", "k", "jiné kóty");
    expect([drawn, planned]).toEqual([1, 2]);
    ask("h", "jiný list");
    expect([drawn, planned]).toEqual([2, 3]);
    ask("jiné zadání");
    expect([drawn, planned]).toEqual([3, 4]);
  });
  it("jiné těleso paměť zahodí", () => {
    let drawn = 0;
    const draw = () => (drawn++, sheet());
    const part = {};
    sheetTrials(part, "h").sheet("k", draw);
    sheetTrials(part, "h").sheet("k", draw);
    expect(drawn).toBe(1);
    sheetTrials({}, "h").sheet("k", draw);
    sheetTrials(part, "h").sheet("k", draw);
    expect(drawn).toBe(3);
  });
});

describe("seznam položek k okótování drží jen u téhož tělesa a zadání", () => {
  const F = (f: Record<string, unknown>) => ({ id: "f1", suppressed: false, ...f }) as unknown as Feature;
  const box = (x: number) => F({ name: "Kvádr 1", type: "box", size: [x, 60, 20], position: [0, 0, 0], centered: false, mode: "new" });
  const views: CheckView[] = [
    { key: "front", x0: 0, y0: -20, w: 100, h: 20, cam: { d: [0, -1, 0], x: [1, 0, 0] } },
    { key: "top", x0: 0, y0: -60, w: 100, h: 60, cam: { d: [0, 0, 1], x: [1, 0, 0] } },
  ];
  const brep = { bbox: [[0, 0, 0], [100, 60, 20]], faces: [], planes: [], cyls: [], cones: [], tori: [], spheres: [], others: [], edges: [] } as unknown as PartGeom;
  const wide = (b: Vec2): DrawingAnnotation => ({ id: "w", view: "top", type: "dim", kind: "horizontal", a: [0, 0], b, offset: 10 }) as DrawingAnnotation;
  const doc = (x: number): CadDoc => ({ ...emptyDoc("Deska"), features: [box(x)] });
  const ok = (d: CadDoc, anns: DrawingAnnotation[], g: PartGeom | undefined = brep) => checkSheet({ doc: d, views, annotations: anns, dimensions: "none", ...(g ? { brep: g } : {}) }).size;

  it("stav z předchozí kontroly se do další nepřenese", () => {
    const d = doc(100);
    const without = ok(d, []);
    const withDim = ok(d, [wide([100, 0])]);
    expect(withDim.ok).toBeGreaterThan(without.ok);
    expect(ok({ ...d, drawings: [] }, [])).toEqual(without);
    expect(ok(d, [wide([100, 0])])).toEqual(withDim);
  });
  it("změněný díl dostane nový seznam", () => {
    const items = (d: CadDoc) => checkSheet({ doc: d, views, annotations: [], dimensions: "none", brep }).items;
    const first = items(doc(100));
    const aux = { ...doc(100), features: [box(100), F({ id: "f2", name: "Osa skici", type: "cylinder", radius: 7, height: 20, position: [30, 30, 0], axis: "Z", mode: "cut" })] };
    expect(items(aux).length).toBeGreaterThan(first.length);
    expect(items(doc(100))).toEqual(first);
  });
});
