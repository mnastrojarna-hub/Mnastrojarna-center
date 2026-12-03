/**
 * Vlna 24, kolo 2, stopa m2 (sestava: pohybová studie, motory, pružiny v sestavě) – regresní testy s neutrální geometrií.
 */
import { describe, expect, it } from "vitest";
import type { FaceGeo, GeoProvider } from "./mates";
import { motionIssues, runMotion } from "./motion";
import { springLite } from "./asm-spring-between";
import { emptyDoc, type AsmComponent, type CadDoc, type Mate, type MateRef, type Placement, type Vec3 } from "./types";

type Geos = Record<string, Record<string, FaceGeo>>;
const provider = (G: Geos): GeoProvider => (r) => G[r.compId]?.[`f${r.face}`] ?? null;
const P = (position: Vec3 = [0, 0, 0], rotation: Vec3 = [0, 0, 0]): Placement => ({ position, rotation });
const comp = (id: string, placement: Placement, fixed = false): AsmComponent => ({ id, name: id, source: { kind: "part", doc: emptyDoc(id) }, placement, ...(fixed ? { fixed: true } : {}) });
const f = (compId: string, face: number): MateRef => ({ compId, face });
const cyl = (origin: Vec3, normal: Vec3, radius: number): FaceGeo => ({ kind: "cylinder", origin, normal, radius });
const Z: Vec3 = [0, 0, 1];

/** deska s uzavřenou drážkou (konce X20 a X80, Y40), čep Ø20 vedený drážkou */
function slotRig(value?: number) {
  const G: Geos = { A: { f0: cyl([0, 0, 0], Z, 10) }, B: { f1: cyl([20, 40, 0], Z, 10), f2: cyl([80, 40, 0], Z, 10) } };
  const m: Mate = { id: "s", type: "slot", a: f("A", 0), b: f("B", 1), c: f("B", 2), ...(value !== undefined ? { value } : {}) };
  const doc: CadDoc = { ...emptyDoc("T"), kind: "assembly", components: [comp("B", P(), true), comp("A", P([20, 40, 30]))], mates: [m] };
  return { doc, geo: provider(G) };
}

describe("QA3-B106: motor v Drážce nepřejede fyzické konce vedení", () => {
  for (const value of [undefined, 0]) {
    it(`drážka ${value === undefined ? "bez polohy" : "s polohou"}: 0→90 mm se zastaví na X80, 0→−30 na X20`, async () => {
      for (const [to, end] of [[90, 80], [60, 80], [-30, 20]] as const) {
        const { doc, geo } = slotRig(value);
        const res = await runMotion(doc, geo, { motors: [{ id: "mo", kind: "linear", mate: "s", from: 0, to }], duration: 1, steps: 36 });
        const xs = res.steps.map((s) => s.place.A.position[0]);
        expect(Math.max(...xs), `${to}`).toBeLessThan(80 + 1e-6);
        expect(Math.min(...xs), `${to}`).toBeGreaterThan(20 - 1e-6);
        expect(xs.at(-1)!, `${to}`).toBeCloseTo(end, 5);
        // za koncem vedení: motor stojí na mezi (ne „vše splněno“)
        if (to !== 60) expect(motionIssues(res, doc).length, `${to}`).toBeGreaterThan(0);
        else expect(res.conflictSteps).toBe(0);
      }
    });
  }
});

describe("QA3-B108: ručně zadaná tuhost platí i pro kontrolu napětí", () => {
  it("d2 De20 L0 50 n8 v montážní délce 40 mm, R = 10 N/mm: F 100 N, τ = 8·F·D/(π·d³) = 572,958 MPa", () => {
    const s = { d: 2, De: 20, L0: 50, n: 8, material: "SH" };
    const auto = springLite(s, 40);
    const man = springLite(s, 40, false, 10);
    expect(auto.tauSeat!).toBeCloseTo((8 * auto.R * 10 * 18) / (Math.PI * 8), 6);
    expect(man.tauSeat!).toBeCloseTo((8 * 100 * 18) / (Math.PI * 8), 6);
    expect(man.taukSeat! / man.tauSeat!).toBeCloseTo(auto.taukSeat! / auto.tauSeat!, 9);
    // na dorazu Ln = 20 mm: F = 10·30 = 300 N
    expect(man.tauLn).toBeCloseTo((8 * 300 * 18) / (Math.PI * 8), 6);
    // geometrická tuhost (náhled v poli) zůstává
    expect(man.R).toBeCloseTo(auto.R, 9);
    expect(springLite(s, 40, false, null).tauSeat).toBeCloseTo(auto.tauSeat!, 9);
  });
});
