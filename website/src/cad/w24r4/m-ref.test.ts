/**
 * Vlna 24, kolo 4, stopa m – TV-036 (protokol TEXT/GUI 4. 12., ref_metody: REF-06, 07, 09–13): metody určení roviny se vstupem,
 * který dřív selhal. Neutrální geometrie (válec R20 × 40, kvádr 60 × 40 × 20), na HEAD:
 *  - REF-10: rovina kolmá na kružnici v bodě MIMO křivku se odmítne se vzdáleností (dřív tiše rovina v jiném místě); bod na
 *    křivce dál projde (normála = tečna),
 *  - REF-13: vlastní rovina s osou X rovnoběžnou s normálou se odmítne (dřív přijata, X = normála); šikmá X se ortogonalizuje,
 *  - REF-07 / REF-13: skica na pomocné rovině se po změně roviny posune s ní (čelo vysunutí Z60 → Z70),
 *  - REF-06 (tečna kružnice), REF-11 (mimoběžné hrany), REF-12 (odkaz na sebe): kontrola, že opravy QA3-B03/B04/B02 platí
 *    (testy w24a-refs.test.ts), zde souhrnně na jednom modelu.
 */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildDoc } from "../build";
import { resolvePlaneDef } from "../ref-resolve";
import { emptyDoc, type CadDoc, type Feature } from "../types";
import "../ext/index";
import "../feat/index";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({ locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"), print: () => undefined, printErr: () => undefined });
  r.setOC(oc as never);
}, 60_000);

const cylCtx = () => {
  const body = r.makeCylinder(20, 40) as unknown as r.Shape3D;
  const top = body.edges.findIndex((e) => Math.abs(e.pointAt(0).z - 40) < 1e-6 && Math.abs(e.pointAt(0.5).z - 40) < 1e-6);
  return { ctx: { body, sketches: new Map(), features: [] }, top };
};

describe("TV-036: metody roviny – vstupy, které dřív selhaly", () => {
  it("REF-10: kolmo na kružnici – bod na křivce projde, bod mimo křivku se odmítne se vzdáleností", () => {
    const { ctx, top } = cylCtx();
    expect(top).toBeGreaterThanOrEqual(0);
    const on = resolvePlaneDef(ctx, { kind: "normalToCurve", curve: { kind: "edge", index: top }, at: { kind: "xyz", p: [20, 0, 40] } } as never);
    expect(on.origin).toEqual([20, 0, 40]);
    expect(Math.abs(on.normal[1])).toBeCloseTo(1, 6);
    expect(() => resolvePlaneDef(ctx, { kind: "normalToCurve", curve: { kind: "edge", index: top }, at: { kind: "xyz", p: [25, 10, 40] } } as never)).toThrow(/Bod leží mimo křivku \(nejblíže 6,926 mm\)|Bod leží mimo křivku \(nejblíže 6\.926 mm\)/);
  });

  it("REF-06: bod + normála = tečna kružnice v Z40 má nulovou složku Z (QA3-B03)", () => {
    const { ctx, top } = cylCtx();
    const p = resolvePlaneDef(ctx, { kind: "pointNormal", p: { kind: "xyz", p: [25, 10, 40] }, dir: { kind: "tangent", ref: { kind: "edge", index: top } } } as never);
    expect(Math.abs(p.normal[2])).toBeLessThan(1e-9);
  });

  it("REF-13: vlastní rovina – X ∥ normála se odmítne, šikmá X se ortogonalizuje", () => {
    const ctx = { body: null, sketches: new Map(), features: [] };
    expect(() => resolvePlaneDef(ctx, { kind: "custom", origin: [0, 0, 10], normal: [0, 0, 1], xDir: [0, 0, 1] })).toThrow(/Osa X roviny je rovnoběžná s normálou/);
    const p = resolvePlaneDef(ctx, { kind: "custom", origin: [0, 0, 10], normal: [0, 0, 1], xDir: [0, 1, 1] });
    expect(p.xDir[2]).toBeCloseTo(0, 12);
    expect(p.xDir[1]).toBeCloseTo(1, 12);
  });

  it("REF-07 / REF-13: skica na vlastní rovině (X = +Y) následuje změnu počátku Z10 → Z20, čelo Z60 → Z70", async () => {
    const doc = (z: number): CadDoc =>
      ({
        ...emptyDoc(),
        features: [
          { id: "p10", name: "Rovina 1", type: "datum", origin: [0, 0, z], normal: [0, 0, 1], xDir: [0, 1, 0], size: 50, planeDef: { kind: "custom", origin: [0, 0, z], normal: [0, 0, 1], xDir: [0, 1, 0] } },
          { id: "s1", name: "Skica 1", type: "sketch", plane: { kind: "custom", origin: [0, 0, 10], normal: [0, 0, 1], xDir: [0, 1, 0], label: "Rovina 1" }, planeDef: { kind: "datum", featureId: "p10" }, entities: [{ id: "c", type: "circle", cx: 10, cy: 0, r: 2 }] },
          { id: "e1", name: "Vysunutí 1", type: "extrude", sketchId: "s1", distance: 50, mode: "new", symmetric: false, reverse: false },
        ] as unknown as Feature[],
      }) as CadDoc;
    for (const [z, top] of [[10, 60], [20, 70]]) {
      const res = await buildDoc(doc(z));
      expect(res.status.every((s) => s.ok)).toBe(true);
      const bb = res.metrics?.bbox;
      expect(bb?.[1][2]).toBeCloseTo(top, 6);
      // střed kružnice lokálně (10; 0), osa X skici = globální +Y → globálně (0; 10)
      expect(((bb?.[0][1] ?? 0) + (bb?.[1][1] ?? 0)) / 2).toBeCloseTo(10, 3);
      expect(((bb?.[0][0] ?? 0) + (bb?.[1][0] ?? 0)) / 2).toBeCloseTo(0, 3);
    }
  }, 60_000);

  it("REF-11 / REF-12: mimoběžné hrany a odkaz roviny na sebe se odmítnou (QA3-B04, QA3-B02)", async () => {
    const box = { id: "b", name: "Kvádr 1", type: "box", size: [60, 40, 20], position: [0, 0, 0], centered: false, mode: "new" };
    const self = { id: "p5", name: "Rovina 5", type: "datum", origin: [0, 0, 25], normal: [0, 0, 1], xDir: [1, 0, 0], size: 50, planeDef: { kind: "datum", featureId: "p5", offset: 5 } };
    const res = await buildDoc({ ...emptyDoc(), features: [box, self] as unknown as Feature[] });
    expect(res.status.find((s) => s.id === "p5")?.error).toMatch(/Cyklick/);
    const body = r.makeBaseBox(20, 20, 20) as unknown as r.Shape3D;
    const es = body.edges.map((e, i) => ({ i, a: [e.startPoint.x, e.startPoint.y, e.startPoint.z], b: [e.endPoint.x, e.endPoint.y, e.endPoint.z] }));
    const vertical = es.find((e) => e.a[0] === e.b[0] && e.a[1] === e.b[1])!;
    const skew = es.find((e) => e.a[2] === e.b[2] && e.a[2] > 0 && ![e.a, e.b].some((p) => p[0] === vertical.a[0] && p[1] === vertical.a[1]))!;
    expect(() => resolvePlaneDef({ body, sketches: new Map(), features: [] }, { kind: "twoEdges", a: { kind: "edge", index: vertical.i }, b: { kind: "edge", index: skew.i } } as never)).toThrow(/mimoběžné/);
  }, 60_000);
});
