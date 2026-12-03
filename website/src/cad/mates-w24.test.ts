/**
 * Vlna 24, stopa sestava – vazby:
 *  * B93 – Kolmo z přesně rovnoběžných rovin (i osa ‖ normála) se natočí (dřív konflikt „100 mm“, cos má v 0° nulovou derivaci);
 *    odchylka Kolmo v konfliktu je úhel ve stupních;
 *  * B94 – Šířka: tatáž stěna dvakrát, kolmé nebo souplošné stěny → odmítnuto před uložením;
 *  * B95 / U117 – Drážka: hodnota 0 z panelu nezamkne čep na 1. konci (čep zůstane uvnitř drážky), stejný konec dvakrát odmítnut.
 */
import { describe, expect, it } from "vitest";
import { apply3, rotMatrix, transformPoint } from "./assembly";
import { kinRefIssue } from "./mate-spec";
import { mateFromPending, solveMates, type FaceGeo, type GeoProvider } from "./mates";
import { devText, mateDev } from "./motion-quasi";
import { poseOf } from "./mates-kin";
import { emptyDoc, type AsmComponent, type CadDoc, type Mate, type MateRef, type Placement, type Vec3 } from "./types";

type Geos = Record<string, Record<string, FaceGeo>>;
const provider = (G: Geos): GeoProvider => (r) => G[r.compId]?.[`f${r.face}`] ?? null;
const P = (position: Vec3 = [0, 0, 0], rotation: Vec3 = [0, 0, 0]): Placement => ({ position, rotation });
const comp = (id: string, placement: Placement, fixed = false): AsmComponent => ({ id, name: id, source: { kind: "part", doc: emptyDoc(id) }, placement, ...(fixed ? { fixed: true } : {}) });
const asm = (comps: AsmComponent[], mates: Mate[]): CadDoc => ({ ...emptyDoc("T"), kind: "assembly", components: comps, mates });
const f = (compId: string, face: number): MateRef => ({ compId, face });
const plane = (origin: Vec3, normal: Vec3): FaceGeo => ({ kind: "plane", origin, normal });
const cyl = (origin: Vec3, normal: Vec3, radius: number): FaceGeo => ({ kind: "cylinder", origin, normal, radius });
const at = (r: ReturnType<typeof solveMates>, id: string) => r.components.find((c) => c.id === id)!.placement;
const dir = (pl: Placement, n: Vec3) => apply3(rotMatrix(pl.rotation), n);
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

describe("vazby sestavy – vlna 24", () => {
  it("B93: Kolmo z rovnoběžných rovin i z osy podél normály se natočí (bez konfliktu)", () => {
    const G: Geos = { B: { f0: plane([0, 0, 10], [0, 0, 1]) }, A: { f0: plane([0, 0, 40], [0, 0, 1]), f1: cyl([0, 0, 0], [0, 0, 1], 10) } };
    for (const face of [0, 1]) {
      const r = solveMates(asm([comp("B", P(), true), comp("A", P([140, 20, 30]))], [{ id: "m", type: "perpendicular", a: f("A", face), b: f("B", 0) }]), provider(G));
      expect(r.status.m, `plocha ${face}`).toBe("ok");
      expect(Math.abs(dot(dir(at(r, "A"), [0, 0, 1]), [0, 0, 1]))).toBeLessThan(1e-6);
    }
  });
  it("B93: odchylka Kolmo je úhel (°), ne mm", () => {
    const G: Geos = { B: { f0: plane([0, 0, 0], [0, 0, 1]) }, A: { f0: plane([0, 0, 0], [0, 0, 1]) } };
    const poses = new Map([["A", poseOf(P())], ["B", poseOf(P())]]);
    const m: Mate = { id: "m", type: "perpendicular", a: f("A", 0), b: f("B", 0) };
    const ctx = { pose: (id: string) => poses.get(id) ?? null, geo: provider(G) } as unknown as Parameters<typeof mateDev>[1];
    const d = mateDev(m, ctx, "Kolmo");
    expect(d.unit).toBe("°");
    expect(d.dev).toBeCloseTo(-90, 6);
    expect(devText(d)).toMatch(/°/);
    expect(devText(d)).not.toMatch(/mm/);
  });
  it("B94: Šířka – tatáž stěna, kolmé nebo souplošné stěny odmítnuty; rovnoběžné projdou", () => {
    const G: Record<string, FaceGeo> = { x0: plane([0, 0, 0], [-1, 0, 0]), x100: plane([100, 0, 0], [1, 0, 0]), y0: plane([0, 0, 0], [0, -1, 0]), x0b: plane([0, 50, 0], [1, 0, 0]) };
    const refs = { a: f("A", 1), c: f("A", 2), b: f("B", 1), d: f("B", 2) };
    const geoBy = (b: string, d: string) => (k: string) => (k === "b" ? G[b] : k === "d" ? G[d] : plane(k === "a" ? [0, 0, 0] : [40, 0, 0], [1, 0, 0]));
    expect(kinRefIssue("width", refs, geoBy("x0", "x100"))).toBeNull();
    expect(kinRefIssue("width", refs, geoBy("x0", "y0"))).toMatch(/nejsou rovnoběžné/);
    expect(kinRefIssue("width", refs, geoBy("x0", "x0b"))).toMatch(/v jedné rovině/);
    expect(kinRefIssue("width", { ...refs, d: f("B", 1) }, geoBy("x0", "x0"))).toMatch(/tatáž plocha/);
    expect(kinRefIssue("width", { ...refs, c: f("A", 1) }, geoBy("x0", "x100"))).toMatch(/tatáž plocha/); // jazýček: totéž čelo dvakrát
    // uložená vadná vazba (starší dokument): konflikt, ne „splněno“
    const GW: Geos = { A: { f1: plane([0, 0, 0], [-1, 0, 0]), f2: plane([40, 0, 0], [1, 0, 0]) }, B: { f1: G.x0, f2: G.y0, f3: G.x100 } };
    const w = (d: number): Mate => ({ id: "m", type: "width", a: f("A", 1), c: f("A", 2), b: f("B", 1), d: f("B", d) });
    const solve = (d: number) => solveMates(asm([comp("B", P(), true), comp("A", P([140, 20, 30]))], [w(d)]), provider(GW));
    expect(solve(2).status.m).toBe("conflict");
    expect(solve(1).status.m).toBe("conflict");
    expect(solve(3).status.m).toBe("ok");
  });
  it("B95 / U117: Drážka – hodnota z panelu nezamkne čep na konci; stejný konec dvakrát odmítnut", () => {
    const m = mateFromPending({ mode: "slot", compId: "A", a: f("A", 0), b: f("B", 1), c: f("B", 2), value: 0 } as never, "m")!;
    expect(m.value).toBeUndefined();
    const G: Geos = { A: { f0: cyl([0, 0, 0], [0, 0, 1], 10) }, B: { f1: cyl([20, 40, 0], [0, 0, 1], 10), f2: cyl([80, 40, 0], [0, 0, 1], 10) } };
    const r = solveMates(asm([comp("B", P(), true), comp("A", P([50, 40, 30]))], [m]), provider(G));
    expect(r.status.m).toBe("ok");
    expect(transformPoint(at(r, "A"), [0, 0, 0])[0]).toBeCloseTo(50, 6); // čep zůstal uvnitř drážky (dřív X20)
    expect(kinRefIssue("slot", { a: f("A", 0), b: f("B", 1), c: f("B", 1) }, (k) => (k === "a" ? G.A.f0 : G.B.f1))).toMatch(/tatáž plocha/);
    expect(kinRefIssue("slot", { a: f("A", 0), b: f("B", 1), c: f("B", 2) }, (k) => (k === "a" ? G.A.f0 : k === "b" ? G.B.f1 : G.B.f2))).toBeNull();
  });
});
