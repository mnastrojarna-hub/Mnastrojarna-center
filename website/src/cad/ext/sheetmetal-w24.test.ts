import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildShape } from "../build";
import { newExtFeature } from "../defaults";
import { emptyDoc, type CadDoc, type Feature, type SketchPlane } from "../types";
import "./index";
import { flatLayout, flatToSvg, polygonArea, segsPolygon } from "./sheetmetal-flat";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 60_000);

const T = 3;
/** souměrná deska 120 × 80 (z ∈ [−1,5; 1,5]), výřezy Ø20 a 20×20 skicou na XY (střední rovina), čtvercová úleva 10 na vrcholu */
function doc(): CadDoc {
  const d = emptyDoc("Deska");
  d.features.push({ id: "s1", name: "Obrys", type: "sketch", plane: { kind: "base", name: "XY", offset: 0 }, entities: [{ id: "e1", type: "rect", cx: 0, cy: 0, w: 120, h: 80, r: 0, angle: 0 }] } as Feature);
  const base = newExtFeature(d, "sheet.base", {});
  if (base.type === "ext") base.data = { ...base.data, sketchId: "s1", direction: "symmetric", t: T, r: 3, k: 0.4 };
  d.features.push(base);
  d.features.push({ id: "s2", name: "Díry", type: "sketch", plane: { kind: "base", name: "XY", offset: 0 }, entities: [{ id: "c", type: "circle", cx: -30, cy: 0, r: 10 }, { id: "q", type: "rect", cx: 20, cy: 0, w: 20, h: 20, r: 0, angle: 0 }] } as Feature);
  const cut = newExtFeature(d, "sheet.cut", {});
  if (cut.type === "ext") cut.data = { sketchId: "s2" };
  d.features.push(cut);
  const rel = newExtFeature(d, "sheet.relief", {});
  // souřadnice zůstaly výchozí [0,0,0], platí odkaz na vrchol (−60; 40; 1,5)
  if (rel.type === "ext") rel.data = { ...rel.data, point: [0, 0, 0], kind: "rect", size: 10, axis: { kind: "axis", axis: "Z" }, pointRef: { kind: "vertex", index: 5, sig: { t: "V", c: [-60, 40, 1.5], s: 0 } } };
  d.features.push(rel);
  return d;
}

describe("B32/B33 rozvin – výřezy a rohová úleva odpovídají 3D dílu", () => {
  it("vnitřní smyčky, jejich polohy a plocha rozvinu = 3D", async () => {
    const d = doc();
    d.features.push(newExtFeature(d, "adv.check", {})); // Q-U05: analytický prvek se tiše přeskočí
    const solid = await buildShape(d);
    expect(solid.status.every((s) => s.ok)).toBe(true);
    const lay = await flatLayout(d, () => null);
    expect(lay.warnings).toEqual([]);
    // dvě vnitřní smyčky (kruh Ø20 v −30;0, čtverec 20 v 20;0), úleva na rohu je zářez v obrysu, ne čtverec uprostřed
    expect(lay.holes).toHaveLength(2);
    const centers = lay.holes.map((h) => {
      const p = segsPolygon(h);
      return [p.reduce((a, q) => a + q[0], 0) / p.length, p.reduce((a, q) => a + q[1], 0) / p.length].map((v) => Math.round(v));
    });
    expect(centers).toEqual([[-30, 0], [20, 0]]);
    const outerArea = Math.abs(polygonArea(segsPolygon(lay.outer)));
    expect(outerArea).toBeCloseTo(120 * 80 - 25, 6);
    expect(segsPolygon(lay.outer).some((p) => p[0] === -55 && p[1] === 35)).toBe(true);
    // objem 3D dílu = (obrys − díry) · t
    const holesArea = Math.PI * 100 + 400;
    expect(r.measureVolume(solid.body!)).toBeCloseTo((outerArea - holesArea) * T, 0);
    // SVG: obrys + 2 díry, žádný čtverec uprostřed tabule
    const svg = flatToSvg(lay);
    expect((svg.match(/<path /g) ?? []).length).toBe(3);
    // rozvinutý model má stejný objem jako ohnutý díl
    d.features.push(newExtFeature(d, "sheet.unfold", {}));
    const flat = await buildShape(d);
    expect(flat.status.at(-1)?.ok).toBe(true);
    expect(r.measureVolume(flat.body!)).toBeCloseTo((outerArea - holesArea) * T, 0);
  }, 90_000);
});

describe("B31 prolis (žebro) – skica na ploše i ve střední rovině dá stejný výstupek", () => {
  const planes: [string, SketchPlane][] = [
    ["horní plocha", { kind: "custom", origin: [0.3, -0.1, 1.5], normal: [0, 0, 1], xDir: [1, 0, 0], label: "Plocha" }],
    ["XY (střední rovina)", { kind: "base", name: "XY", offset: 0 }],
  ];
  for (const [nm, plane] of planes)
    it(nm, async () => {
      const d = emptyDoc("Deska");
      d.features.push({ id: "s1", name: "Obrys", type: "sketch", plane: { kind: "base", name: "XY", offset: 0 }, entities: [{ id: "e1", type: "rect", cx: 0, cy: 0, w: 120, h: 80, r: 0, angle: 0 }] } as Feature);
      const base = newExtFeature(d, "sheet.base", {});
      if (base.type === "ext") base.data = { ...base.data, sketchId: "s1", direction: "symmetric", t: T, r: 3, k: 0.4 };
      d.features.push(base);
      d.features.push({ id: "s3", name: "Osa", type: "sketch", plane, entities: [{ id: "l", type: "line", a: [-30, 24], b: [30, 24] }] } as Feature);
      const rib = newExtFeature(d, "sheet.rib", {});
      if (rib.type === "ext") rib.data = { sketchId: "s3", width: 8, height: 4 };
      d.features.push(rib);
      const res = await buildShape(d);
      expect(res.status.every((s) => s.ok)).toBe(true);
      const v = r.measureVolume(res.body!);
      // deska 28 800 + zaoblený výstupek 60 × 8 × 4 (méně než hranol 1 920)
      expect(v).toBeGreaterThan(28800 + 1000);
      expect(v).toBeLessThan(28800 + 1920);
      expect(res.body!.boundingBox.bounds[1][2]).toBeCloseTo(1.5 + 4, 2);
    }, 60_000);
});

describe("QA3-B34 – křížový zlom panelu s rohovým zářezem: rozvin = skutečné linie zlomu", () => {
  it("6 paprsků ke všem vrcholům zářezového obrysu, žádná linie do odebraného rohu", async () => {
    const d = doc();
    const cb = newExtFeature(d, "sheet.crossbreak", {});
    if (cb.type === "ext") cb.data = { ...cb.data, angle: 1.5 };
    d.features.push(cb);
    const solid = await buildShape(d);
    expect(solid.status.every((s) => s.ok), JSON.stringify(solid.status.map((s) => s.error ?? "ok"))).toBe(true);
    const lay = await flatLayout(d, () => null);
    const f = lay.forms.find((x) => x.tool === "crossbreak")!;
    expect(f).toBeTruthy();
    const ends = f.lines!.flat();
    expect(ends.some((p) => Math.abs(p[0] + 60) < 1e-6 && Math.abs(p[1] - 40) < 1e-6)).toBe(false);
    expect(f.lines!.length).toBe(6);
    for (const v of [[-55, 40], [-55, 35], [-60, 35]]) expect(ends.some((p) => Math.abs(p[0] - v[0]) < 1e-6 && Math.abs(p[1] - v[1]) < 1e-6), String(v)).toBe(true);
  }, 120_000);
});
