/**
 * Vlna 24, kolo 4, stopa m – duplicity z protokolu 4. 12. ověřené na HEAD (plech):
 *  - PE-005 (QA3-B31): prolis (žebro) 6 × 2 i 8 × 4 skicou na horní ploše i v XY (střední rovině) – výstupek vznikne, objem
 *    i obálka narostou a STEP po načtení má stejnou obálku (dřív: na ploše prázdný model, v XY objem beze změny);
 *  - PE-009 / PE-011 (QA3-B32 / B33): rozvin souměrného plechu s výřezy v XY, rohovou úlevou odkazem na vrchol a lemem
 *    Kapka na hraně +X – v rozvinu i SVG jsou díra Ø20 a čtverec 20 × 20 na svých místech, úleva je zářez v rohu
 *    (dřív SVG 137,18 × 80 s dírou 10 × 10 uprostřed, výřezy chyběly). Neutrální deska 120 × 80 × 3.
 */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildShape } from "../build";
import { newExtFeature } from "../defaults";
import { emptyDoc, type CadDoc, type Feature, type SketchPlane } from "../types";
import "../ext/index";
import { flatLayout, flatToSvg, polygonArea, segsPolygon, type EdgeGeom } from "../ext/sheetmetal-flat";
import { writeStepFile } from "../formats/export";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 60_000);

const T = 3;
const plate = (): CadDoc => {
  const d = emptyDoc("Deska");
  d.features.push({ id: "s1", name: "Obrys", type: "sketch", plane: { kind: "base", name: "XY", offset: 0 }, entities: [{ id: "e1", type: "rect", cx: 0, cy: 0, w: 120, h: 80, r: 0, angle: 0 }] } as Feature);
  const base = newExtFeature(d, "sheet.base", {});
  if (base.type === "ext") base.data = { ...base.data, sketchId: "s1", direction: "symmetric", t: T, r: 3, k: 0.4 };
  d.features.push(base);
  return d;
};
const push = (d: CadDoc, ext: string, data: Record<string, unknown>) => {
  const f = newExtFeature(d, ext, {});
  if (f.type === "ext") f.data = { ...f.data, ...data };
  d.features.push(f);
  return f;
};

describe("PE-005 (QA3-B31): prolis 6 × 2 i 8 × 4 na ploše i v XY", () => {
  const planes: [string, SketchPlane][] = [
    ["horní plocha", { kind: "custom", origin: [0.3, -0.1, 1.5], normal: [0, 0, 1], xDir: [1, 0, 0], label: "Plocha" }],
    ["XY", { kind: "base", name: "XY", offset: 0 }],
  ];
  for (const [w, h] of [[6, 2], [8, 4]])
    for (const [nm, plane] of planes)
      it(`${w} × ${h} – ${nm}`, async () => {
        const d = plate();
        d.features.push({ id: "s3", name: "Osa", type: "sketch", plane, entities: [{ id: "l", type: "line", a: [-30, 24], b: [30, 24] }] } as Feature);
        push(d, "sheet.rib", { sketchId: "s3", width: w, height: h });
        const res = await buildShape(d);
        expect(res.status.every((s) => s.ok), JSON.stringify(res.status.map((s) => s.error ?? "ok"))).toBe(true);
        const v = r.measureVolume(res.body!);
        expect(v).toBeGreaterThan(28800 + 60 * w * h * 0.4); // výstupek opravdu přibyl
        expect(v).toBeLessThan(28800 + 60 * w * h);
        const top = res.body!.boundingBox.bounds[1][2];
        expect(top).toBeCloseTo(1.5 + h, 2);
        // STEP po načtení: stejná obálka (dřív o 2,5 mm menší)
        const back = (await r.importSTEP(new Blob([writeStepFile(res.body as r.Shape3D) as BlobPart]))) as r.Shape3D;
        expect(back.boundingBox.bounds[1][2]).toBeCloseTo(top, 3);
        expect(r.measureVolume(back)).toBeCloseTo(v, 0);
      }, 90_000);
});

describe("PE-009 / PE-011 (QA3-B32 / B33): rozvin s výřezy, rohovou úlevou a lemem Kapka", () => {
  it("rozvin i SVG mají díru Ø20 a čtverec 20 × 20 na místě, úleva je zářez v rohu, lem prodlouží tabuli", async () => {
    const d = plate();
    d.features.push({ id: "s2", name: "Díry", type: "sketch", plane: { kind: "base", name: "XY", offset: 0 }, entities: [{ id: "c", type: "circle", cx: -30, cy: 0, r: 10 }, { id: "q", type: "rect", cx: 20, cy: 0, w: 20, h: 20, r: 0, angle: 0 }] } as Feature);
    push(d, "sheet.cut", { sketchId: "s2" });
    // souřadnice výchozí [0,0,0], platí odkaz na vrchol (−60; 40; 1,5) – jako v GUI
    push(d, "sheet.relief", { point: [0, 0, 0], kind: "rect", size: 10, axis: { kind: "axis", axis: "Z" }, pointRef: { kind: "vertex", index: 5, sig: { t: "V", c: [-60, 40, 1.5], s: 0 } } });
    const before = await buildShape(d);
    expect(before.status.every((s) => s.ok)).toBe(true);
    const edge = (before.body as r.Shape3D).edges.findIndex((e) => e.geomType === "LINE" && Math.abs(e.startPoint.x - 60) < 1e-6 && Math.abs(e.endPoint.x - 60) < 1e-6 && Math.abs(e.startPoint.z - 1.5) < 1e-6 && Math.abs(e.endPoint.z - 1.5) < 1e-6);
    expect(edge).toBeGreaterThanOrEqual(0);
    push(d, "sheet.hem", { edges: [edge], length: 8, kind: "teardrop", radius: 2, closeAngle: 45, flip: false, position: "bendOutside" });
    const bent = await buildShape(d);
    expect(bent.status.every((s) => s.ok), JSON.stringify(bent.status.map((s) => s.error ?? "ok"))).toBe(true);
    const cache = new Map<number, r.Shape3D | null>();
    const resolve = async (fi: number, ei: number): Promise<EdgeGeom | null> => {
      if (!cache.has(fi)) cache.set(fi, (await buildShape(d, fi - 1)).body as r.Shape3D | null);
      const e = cache.get(fi)?.edges[ei];
      return e && e.geomType === "LINE" ? { a: [e.startPoint.x, e.startPoint.y, e.startPoint.z], b: [e.endPoint.x, e.endPoint.y, e.endPoint.z] } : null;
    };
    const lay = await flatLayout(d, resolve);
    expect(lay.holes).toHaveLength(2);
    const centers = lay.holes.map((h) => {
      const p = segsPolygon(h);
      return [p.reduce((a, q) => a + q[0], 0) / p.length, p.reduce((a, q) => a + q[1], 0) / p.length].map((v) => Math.round(v));
    });
    expect(centers).toEqual([[-30, 0], [20, 0]]);
    const outer = segsPolygon(lay.outer);
    expect(outer.some((p) => Math.abs(p[0] + 55) < 1e-6 && Math.abs(p[1] - 35) < 1e-6)).toBe(true); // zářez úlevy v rohu
    const xs = outer.map((p) => p[0]);
    expect(Math.min(...xs)).toBeCloseTo(-60, 6);
    expect(Math.max(...xs)).toBeGreaterThan(60 + 8); // lem rozvinutý za hranou +X
    expect(lay.bends.length).toBeGreaterThanOrEqual(1);
    const svg = flatToSvg(lay);
    expect((svg.match(/<path /g) ?? []).length).toBeGreaterThanOrEqual(3); // obrys + 2 díry
    // rozvinutý model: díry jsou i v tělese (objem = (obrys − díry) · t)
    push(d, "sheet.unfold", {});
    const flat = await buildShape(d);
    expect(flat.status.at(-1)?.ok).toBe(true);
    const outerArea = Math.abs(polygonArea(outer));
    expect(r.measureVolume(flat.body!)).toBeCloseTo((outerArea - Math.PI * 100 - 400) * T, 0);
  }, 120_000);
});
