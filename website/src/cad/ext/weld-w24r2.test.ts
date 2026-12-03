/** QA3-U38 (vlna 24, kolo 2): sražení špiček styčníku nad mez = chyba s horní mezí, ne tiché omezení. */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildDoc } from "../build";
import { newExtFeature } from "../defaults";
import { emptyDoc, type CadDoc, type Feature } from "../types";
import "./index";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 60_000);

const lineSketch = (id: string, pts: [number, number][], closed = false): Feature => ({
  id,
  name: "Osy",
  type: "sketch",
  plane: { kind: "base", name: "XY", offset: 0 },
  entities: [{ id: "p", type: "polyline", points: pts, closed }],
});
const docWith = (features: Feature[]): CadDoc => ({ ...emptyDoc("Svařenec"), features });
const member = (doc: CadDoc, data: Record<string, unknown>) => {
  const f = newExtFeature(doc, "weld.member", {});
  if (f.type === "ext") f.data = { ...f.data, ...data };
  return f;
};
const ext = (doc: CadDoc, id: string, data: Record<string, unknown>) => {
  const f = newExtFeature(doc, id, {});
  if (f.type === "ext") f.data = { ...f.data, ...data };
  return f;
};
describe("QA3-U38 – styčník", () => {
  it("sražení v mezi staví a mění objem; nad mez a záporné = chyba s mezí", async () => {
    const d = docWith([lineSketch("s", [[0, 0], [300, 0], [300, 200]])]);
    const base = { ...d, features: [...d.features, member(d, { sketchId: "s", corner: "mitre" })] };
    const b0 = await buildDoc(base);
    const faces = b0.body!.faces;
    const f1 = faces.findIndex((f) => f.geomType === "PLANE" && Math.abs(f.center.y - 20) < 1e-3 && f.normalAt(f.center).y > 0.99 && f.center.x < 290);
    const f2 = faces.findIndex((f) => f.geomType === "PLANE" && Math.abs(f.center.x - 280) < 1e-3 && f.normalAt(f.center).x < -0.99 && f.center.y > 30);
    const g = (chamfer: number) => buildDoc({ ...base, features: [...base.features, ext(base, "weld.gusset", { faces: [f1, f2], d1: 40, d2: 30, t: 4, chamfer })] });
    const ok0 = await g(0);
    const ok10 = await g(10);
    expect(ok10.status.every((s) => s.ok), ok10.status.map((s) => s.error).join()).toBe(true);
    expect(ok10.metrics!.volume).toBeLessThan(ok0.metrics!.volume);
    for (const bad of [50, 100, 13.6]) {
      const res = await g(bad);
      expect(res.status.at(-1)!.ok).toBe(false);
      expect(String(res.status.at(-1)!.error)).toMatch(/nejvýše 13,5 mm|nejvýše 13.5 mm/);
    }
    expect(String((await g(-1)).status.at(-1)!.error)).toMatch(/nesmí být záporné/);
  }, 120_000);
});

describe("QA3-B35 – zaoblené rohy jäklu", () => {
  it("obdélníkový jäkl 50×30×3: 8 válcových ploch rohů (4 vnější + 4 vnitřní), objem = přesná plocha × délka", async () => {
    const d = docWith([lineSketch("s", [[0, 0], [100, 0]])]);
    const res = await buildDoc({ ...d, features: [...d.features, member(d, { sketchId: "s", family: "rhs", w: 50, h: 30, t: 3 })] });
    expect(res.status.every((s) => s.ok), res.status.map((s) => s.error).join()).toBe(true);
    const cyl = res.body!.faces.filter((f) => f.geomType === "CYLINDRE" || f.geomType === "CYLINDER");
    expect(cyl.length).toBe(8);
    const area = 50 * 30 - (4 - Math.PI) * 36 - (44 * 24 - (4 - Math.PI) * 9);
    expect(res.metrics!.volume).toBeCloseTo(area * 100, 1);
  }, 60_000);
});
