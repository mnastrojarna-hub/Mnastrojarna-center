import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildShape } from "../build";
import { newExtFeature } from "../defaults";
import { emptyDoc, type CadDoc, type Feature } from "../types";
import "./index";
import { flatLayout } from "./sheetmetal-flat";
import { refOffsetPoint } from "./sheetmetal-form-geom";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 60_000);

/** deska 120 × 80 × 2 (z ∈ [0; 2]) a důlek – buď v bodě [x, y], nebo od referenčního bodu s odsazením */
function plate(dimple: Record<string, unknown>): CadDoc {
  const d = emptyDoc("Deska");
  d.features.push({ id: "s1", name: "Obrys", type: "sketch", plane: { kind: "base", name: "XY", offset: 0 }, entities: [{ id: "e1", type: "rect", cx: 0, cy: 0, w: 120, h: 80, r: 0, angle: 0 }] } as Feature);
  const base = newExtFeature(d, "sheet.base", {});
  if (base.type === "ext") base.data = { ...base.data, sketchId: "s1", t: 2, r: 2, k: 0.4 };
  d.features.push(base);
  const f = newExtFeature(d, "sheet.dimple", {});
  if (f.type === "ext") f.data = { ...f.data, face: [], ...dimple };
  d.features.push(f);
  return d;
}
const box = (s: r.Shape3D) => s.boundingBox.bounds.flat().map((v) => Math.round(v * 1000) / 1000);

describe("QA3-U37 – tvářecí nástroj od referenčního bodu s odsazením", () => {
  it("odsazení v osách roviny plochy, promítnutí na plochu", () => {
    expect(refOffsetPoint([-60, 40, 0], [0, 0, 2], [0, 0, 1], 20, -15)).toEqual([-40, 25, 2]);
    // plocha kolmá na Y: osy X, Z
    expect(refOffsetPoint([0, 7, 0], [0, 10, 0], [0, 1, 0], 5, 3)).toEqual([5, 10, 3]);
  });
  it("roh desky + (20; −15) = stejný důlek jako v bodě [−40; 25]; rozvin má stopu na stejném místě", async () => {
    const byPoint = plate({ points: [[-40, 25]] });
    const byRef = plate({ points: [], atRef: { kind: "xyz", p: [-60, 40, 2] }, atDx: 20, atDy: -15 });
    const a = await buildShape(byPoint);
    const b = await buildShape(byRef);
    expect(a.status.every((s) => s.ok)).toBe(true);
    expect(b.status.every((s) => s.ok)).toBe(true);
    expect(r.measureVolume(b.body!)).toBeCloseTo(r.measureVolume(a.body!), 3);
    expect(box(b.body!)).toEqual(box(a.body!));
    const la = await flatLayout(byPoint, () => null);
    const lb = await flatLayout(byRef, () => null);
    expect(lb.forms.map((x) => x.centers)).toEqual(la.forms.map((x) => x.centers));
    expect(lb.warnings).toEqual(la.warnings);
  });
  it("bez bodu i bez odkazu: srozumitelná chyba", async () => {
    const res = await buildShape(plate({ points: [] }));
    expect(res.status.some((s) => !s.ok && /referenční bod s odsazením/.test(s.error ?? ""))).toBe(true);
  });
});
