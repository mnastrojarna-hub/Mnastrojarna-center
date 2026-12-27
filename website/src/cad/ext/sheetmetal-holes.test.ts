/**
 * Otvory v plechu zadané mimo kartu Plech (Díra, Vysunutí ubrat, Pole, Zrcadlení) v rozvinu – dřív je rozvin vynechal jen
 * s varováním a podle DXF by se vyrobil špatný díl. Teď jsou na místě, nebo se výstup zastaví chybou.
 */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildShape } from "../build";
import { newExtFeature } from "../defaults";
import { emptyDoc, type CadDoc, type Feature, type Vec3 } from "../types";
import "./index";
import { bendAllowance, flatToDxf, polygonArea, segsPolygon, type FlatLayout } from "./sheetmetal-flat";
import { kernelLayout } from "./sheetmetal-flat-kernel";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 60_000);

const T = 2;
const RB = 2;
const K = 0.44;
const BA = bendAllowance(90, RB, T, K);

/** deska 100 × 60 × 2 (z 0–2) s přírubou 30 mm nahoru z hrany y = +30: vnitřní líc příruby y = 32, vnější y = 34, z 4–34 */
async function angleDoc(data: Record<string, unknown> = {}): Promise<CadDoc> {
  const doc = emptyDoc("Uhelnik");
  doc.features.push({ id: "s1", name: "Obrys", type: "sketch", plane: { kind: "base", name: "XY", offset: 0 }, entities: [{ id: "e1", type: "rect", cx: 0, cy: 0, w: 100, h: 60, r: 0, angle: 0 }] } as Feature);
  const base = newExtFeature(doc, "sheet.base", {});
  if (base.type === "ext") base.data = { ...base.data, sketchId: "s1", direction: "normal", t: T, r: RB, k: K };
  doc.features.push(base);
  const body = (await buildShape(doc)).body!;
  const ei = body.edges.findIndex((e) => e.geomType === "LINE" && [e.startPoint, e.endPoint].every((p) => Math.abs(p.y - 30) < 1e-6 && Math.abs(p.z - T) < 1e-6));
  const fl = newExtFeature(doc, "sheet.flange", { edges: [ei] });
  if (fl.type === "ext") fl.data = { ...fl.data, length: 30, angle: 90, radius: 0, ...data };
  doc.features.push(fl);
  return doc;
}
type HoleData = Partial<Extract<Feature, { type: "hole" }>>;
const hole = (name: string, position: Vec3, diameter: number, more: HoleData = {}): Feature => ({ id: name, name, type: "hole", position, axis: "Z", flip: false, diameter, depth: 0, cbDiameter: 0, cbDepth: 0, ...more }) as Feature;
const vec = (v: Vec3) => ({ dirDef: { kind: "vector", v } }) as unknown as HoleData;

const centre = (l: FlatLayout["holes"][number]) => {
  const p = segsPolygon(l);
  return [(Math.min(...p.map((q) => q[0])) + Math.max(...p.map((q) => q[0]))) / 2, (Math.min(...p.map((q) => q[1])) + Math.max(...p.map((q) => q[1]))) / 2];
};
const areaOf = (l: FlatLayout["outer"]) => Math.abs(polygonArea(segsPolygon(l)));
/** plochý díl z prvku Rozvinout musí mít objem = plocha rozvinu × t (výkres rozvinu se kreslí z něj) */
async function unfolded(doc: CadDoc) {
  const d = structuredClone(doc);
  d.features.push(newExtFeature(d, "sheet.unfold", {}));
  const res = await buildShape(d);
  return { st: res.status.at(-1)!, v: res.body ? r.measureVolume(res.body) : 0, body: res.body as r.Shape3D };
}

describe("rozvin plechu s dírami příkazem Díra", () => {
  it("díra v základně i v přírubě: poloha, průměr, DXF i plochý díl", async () => {
    const doc = await angleDoc();
    doc.features.push(hole("zakladna", [10, 5, 2], 8), hole("priruba", [20, 34, 20], 6, { axis: "Y" }));
    const lay = await kernelLayout(doc);
    expect(lay.warnings).toEqual([]);
    expect(lay.holes).toHaveLength(2);
    expect(centre(lay.holes[0])[0]).toBeCloseTo(10, 3);
    expect(centre(lay.holes[0])[1]).toBeCloseTo(5, 3);
    expect(centre(lay.holes[1])[0]).toBeCloseTo(20, 3);
    expect(centre(lay.holes[1])[1]).toBeCloseTo(30 + BA + 16, 3);
    const dxf = flatToDxf(lay);
    const arcs = dxf.split("\nARC\n").slice(1).map((x) => +x.split("\n40\n")[1].split("\n")[0]);
    expect(arcs).toEqual([4, 4, 3, 3]);
    const u = await unfolded(doc);
    expect(u.st.error ?? "ok").toBe("ok");
    expect(u.v).toBeCloseTo((100 * (60 + BA + 30) - Math.PI * (16 + 9)) * T, 1);
  }, 120_000);

  it("jedna díra skrz základnu i protější přírubu (U profil) dá v rozvinu dva otvory", async () => {
    const doc = await angleDoc({ length: 40 });
    const body = (await buildShape(doc)).body!;
    // druhá příruba na konci první: vrací se nad základnu
    const ei = body.edges.findIndex((e) => e.geomType === "LINE" && [e.startPoint, e.endPoint].every((p) => Math.abs(p.y - 32) < 1e-6 && Math.abs(p.z - 44) < 1e-6));
    const f2 = newExtFeature(doc, "sheet.flange", { edges: [ei] });
    if (f2.type === "ext") f2.data = { ...f2.data, length: 30, angle: 90, radius: 0 };
    doc.features.push(f2, hole("skrz", [0, 20, 48], 5));
    const st = (await buildShape(doc)).status;
    expect(st.map((s) => s.error ?? "ok")).toEqual(st.map(() => "ok"));
    const lay = await kernelLayout(doc);
    expect(lay.holes).toHaveLength(2);
    const y = lay.holes.map((h) => centre(h)[1]).sort((a, b) => a - b);
    expect(y[0]).toBeCloseTo(20, 3);
    expect(y[1]).toBeCloseTo(30 + BA + 40 + BA + 10, 3);
  }, 120_000);

  for (const [nm, D] of [["jen v ohybu", 2], ["přes ohyb do obou ploch", 10]] as const)
    it(`díra ${nm}: obrys podle neutrálního vlákna, na ose ohybu, s upozorněním`, async () => {
      const doc = await angleDoc();
      const s = Math.SQRT1_2;
      doc.features.push(hole("roh", [0, 30 + 4 * s, 4 - 4 * s], D, vec([0, s, -s])));
      const lay = await kernelLayout(doc);
      expect(lay.holes).toHaveLength(1);
      expect(lay.warnings.join()).toMatch(/přes ohyb/);
      const [x, y] = centre(lay.holes[0]);
      expect(x).toBeCloseTo(0, 2);
      expect(y).toBeCloseTo(30 + BA / 2, 2);
      const p = segsPolygon(lay.holes[0]);
      expect(Math.max(...p.map((q) => q[0]))).toBeCloseTo(D / 2, 2);
      // délka přes ohyb: kruh na neutrální ploše rozvinutý po oblouku a dál po šikmých rovinách
      const rn = RB + K * T;
      const e = D / 2;
      const arcHalf = rn * s;
      const len = e <= arcHalf ? rn * Math.asin(e / rn) : BA / 2 + (e - arcHalf) / s;
      expect(Math.max(...p.map((q) => q[1])) - y).toBeCloseTo(len, 1);
      expect((await unfolded(doc)).st.error ?? "ok").toBe("ok");
    }, 120_000);

  it("závitová díra = vrták, zahloubená = průchozí otvor s upozorněním", async () => {
    const doc = await angleDoc();
    doc.features.push(hole("M5", [-20, 0, 2], 4.2, { kind: "tapped", thread: "M5" }), hole("zapuštěná", [20, 0, 2], 4, { kind: "countersink", csDiameter: 7, csAngle: 90 } as HoleData));
    const lay = await kernelLayout(doc);
    expect(lay.holes.map((h) => +Math.sqrt(areaOf(h) / Math.PI).toFixed(1))).toEqual([2.1, 2]);
    expect(lay.warnings.join()).toMatch(/zahloubení/);
  }, 120_000);

  it("pole, zrcadlení a vysunutí ubrat; otvor přes okraj je zářez v obrysu", async () => {
    const doc = await angleDoc();
    doc.features.push(
      hole("d1", [-40, 0, 2], 4),
      { id: "p1", name: "Pole", type: "pattern", featureId: "d1", kind: "linear", count: 3, spacing: 10, direction: [1, 0, 0] } as Feature,
      { id: "m1", name: "Zrcadlo", type: "mirror", plane: "YZ", offset: 0, keepOriginal: true, featureIds: ["d1"] } as Feature,
      { id: "s2", name: "Okno", type: "sketch", plane: { kind: "base", name: "XY", offset: 0 }, entities: [{ id: "q", type: "rect", cx: 20, cy: -10, w: 12, h: 8, r: 0, angle: 0 }] } as Feature,
      { id: "x1", name: "Okno skrz", type: "extrude", sketchId: "s2", distance: 5, symmetric: true, reverse: false, mode: "cut" } as Feature,
      hole("okraj", [0, -30, 2], 10),
    );
    const st = (await buildShape(doc)).status;
    expect(st.map((s) => s.error ?? "ok")).toEqual(st.map(() => "ok"));
    const lay = await kernelLayout(doc);
    expect(lay.holes.map((h) => centre(h).map((v) => +v.toFixed(2)))).toEqual([[-40, 0], [-30, 0], [-20, 0], [40, 0], [20, -10]]);
    expect(lay.outer.some((s) => s.kind === "arc")).toBe(true);
    const u = await unfolded(doc);
    expect(u.v).toBeCloseTo((100 * (90 + BA) - 4 * Math.PI * 4 - 96 - (Math.PI * 25) / 2) * T, 0);
  }, 120_000);

  it("co rozvinout nejde, výstup zastaví a řekne proč", async () => {
    const cases: [Feature, RegExp][] = [
      [hole("slepá", [0, 0, 2], 5, { depth: 1 }), /„slepá“.*neprojde plechem skrz/],
      [hole("podél", [0, 33, 34], 1), /„podél“.*neprojde|„podél“.*zasahuje|„podél“.*ohybu/],
      [hole("šikmá", [0, 0, 2], 5, vec([0, 0.5, 1])), /„šikmá“.*není kolmý/],
      [{ id: "b", name: "Nálitek", type: "box", size: [10, 10, 5], position: [0, 0, 2], centered: true, mode: "add" } as Feature, /„Nálitek“.*přidává/],
    ];
    for (const [f, re] of cases) {
      const doc = await angleDoc();
      doc.features.push(f);
      await expect(kernelLayout(doc), f.name).rejects.toThrow(re);
      const u = await unfolded(doc);
      expect(u.st.ok, f.name).toBe(false);
      expect(u.st.error).toMatch(/Rozvin zastaven/);
    }
  }, 180_000);

  it("sražení hran rozvin nezastaví (dělá se po vyřezání), zaoblený roh desky v obrysu je", async () => {
    const doc = await angleDoc();
    const body = (await buildShape(doc)).body!;
    const corner = body.edges.findIndex((e) => e.geomType === "LINE" && [e.startPoint, e.endPoint].every((p) => Math.abs(p.x - 50) < 1e-6 && Math.abs(p.y + 30) < 1e-6));
    doc.features.push({ id: "f1", name: "Roh", type: "fillet", radius: 8, edges: [corner] } as Feature);
    const lay = await kernelLayout(doc);
    expect(areaOf(lay.outer)).toBeCloseTo(100 * (90 + BA) - (1 - Math.PI / 4) * 64, 0);
    const b2 = (await buildShape(doc)).body!;
    const top = b2.edges.findIndex((e) => e.geomType === "LINE" && [e.startPoint, e.endPoint].every((p) => Math.abs(p.y + 30) < 1e-6 && Math.abs(p.z - T) < 1e-6));
    doc.features.push({ id: "c1", name: "Srazit", type: "chamfer", distance: 0.3, edges: [top] } as Feature);
    const l2 = await kernelLayout(doc);
    expect(l2.warnings.join()).toMatch(/dělá se po vyřezání/);
    expect(areaOf(l2.outer)).toBeCloseTo(areaOf(lay.outer), 6);
  }, 120_000);

  it("ohyb „materiál uvnitř“ zkrátí rozvin o R + t a díra v přírubě sedí", async () => {
    const doc = await angleDoc({ position: "materialInside" });
    // příruba: vnitřní líc y = 28, vnější y = 30
    doc.features.push(hole("d", [0, 30, 20], 6, { axis: "Y" }));
    const lay = await kernelLayout(doc);
    expect(lay.bbox[1][1] - lay.bbox[0][1]).toBeCloseTo(60 - (RB + T) + BA + 30, 6);
    expect(centre(lay.holes[0])[1]).toBeCloseTo(30 - 4 + BA + 16, 3);
  }, 120_000);
});
