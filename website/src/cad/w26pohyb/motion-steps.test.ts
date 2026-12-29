/**
 * Vlna 26 N22-01 / N22-02 (bez jádra, syntetická geometrie): motor, který se za krok studie otočí o víc než 180°, nesmí dát
 * konflikty ani jiné polohy než jemné krokování; krajní polohy zdvihu patří do výsledku při libovolném počtu kroků.
 */
import { describe, expect, it } from "vitest";
import type { FaceGeo, GeoProvider } from "../mates";
import { rigidMotionGroups } from "../motion-groups";
import { runMotion, rotationAngleDeg, type MotionResult } from "../motion";
import { emptyDoc, type AsmComponent, type CadDoc, type Mate, type MateRef, type MotionStudy, type Placement, type Vec3 } from "../types";

const P = (position: Vec3 = [0, 0, 0], rotation: Vec3 = [0, 0, 0]): Placement => ({ position, rotation });
const comp = (id: string, placement: Placement, fixed = false): AsmComponent => ({ id, name: id, source: { kind: "part", doc: emptyDoc(id) }, placement, ...(fixed ? { fixed: true } : {}) });
const f = (compId: string, face: number): MateRef => ({ compId, face });
const Z: Vec3 = [0, 0, 1];
const cyl = (origin: Vec3, normal: Vec3 = Z, radius = 5): FaceGeo => ({ kind: "cylinder", origin, normal, radius });
const plane = (origin: Vec3, normal: Vec3): FaceGeo => ({ kind: "plane", origin, normal });
const G: Record<string, Record<string, FaceGeo>> = {
  Rám: { f0: cyl([0, 0, 0]), f1: cyl([60, 0, 0]), f2: plane([0, 0, 10], Z), f3: cyl([0, 100, 0], [1, 0, 0]), f4: plane([0, 90, 0], [0, -1, 0]) },
  Motor: { f0: cyl([0, 0, 0]), f1: plane([0, 0, 0], [0, 0, -1]) },
  Pastorek: { f0: cyl([0, 0, 0]), f1: plane([0, 0, 0], [0, 0, -1]) },
  Šroub: { f0: cyl([0, 0, 0], [1, 0, 0]) },
};
const geo: GeoProvider = (r) => G[r.compId]?.[`f${r.face}`] ?? null;
/** motor souosý s rámem, pastorek zabírá s motorem v poměru `ratio` (víc než motor), vše na čelní rovině rámu */
function drive(ratio = 1): CadDoc {
  const mates: Mate[] = [
    { id: "cm", type: "concentric", a: f("Motor", 0), b: f("Rám", 0) },
    { id: "pm", type: "mate", a: f("Motor", 1), b: f("Rám", 2) },
    { id: "cp", type: "concentric", a: f("Pastorek", 0), b: f("Rám", 1) },
    { id: "pp", type: "mate", a: f("Pastorek", 1), b: f("Rám", 2) },
    { id: "gr", type: "gear", a: f("Pastorek", 0), b: f("Motor", 0), value: ratio },
  ];
  return { ...emptyDoc("Pohon"), kind: "assembly", components: [comp("Rám", P(), true), comp("Motor", P([0, 0, 10])), comp("Pastorek", P([60, 0, 10]))], mates };
}
const study = (steps: number, to = 3888, duration = 1): MotionStudy => ({ motors: [{ id: "m1", kind: "rotary", mate: "cm", from: 0, to }], duration, steps });
const at = (r: MotionResult, t: number) => r.steps.find((s) => Math.abs(s.t - t) < 1e-9)!;

describe("N22-01 motor nad 180° za krok", () => {
  for (const [steps, ratio] of [[30, 1], [12, 1], [30, 3], [7, 2]] as const)
    it(`3 888 °/s, ${steps} kroků (${Math.round(3888 / steps)}°/krok), převod ${ratio}: 0 konfliktů a polohy jako u jemného krokování`, async () => {
      const a = await runMotion(drive(ratio), geo, study(steps));
      expect(a.conflictSteps).toBe(0);
      const fine = await runMotion(drive(ratio), geo, study(steps * 40));
      expect(fine.conflictSteps).toBe(0);
      for (const s of a.steps)
        for (const id of ["Motor", "Pastorek"]) {
          const q = at(fine, s.t).place[id];
          expect(rotationAngleDeg(s.place[id].rotation, q.rotation), `${id} krok ${s.i}`).toBeLessThan(0.01);
          expect(Math.hypot(...[0, 1, 2].map((k) => s.place[id].position[k] - q.position[k]))).toBeLessThan(1e-3);
        }
      // převod platí v součtu otáček, ne jen modulo: 3 888° motoru
      expect(a.steps[a.steps.length - 1].motors[0]).toBeCloseTo(3888, 6);
    });
  it("celkové natočení ve výpisu počítá skutečné otáčky, ne nejkratší cestu mezi kroky (vlna 27)", async () => {
    for (const steps of [12, 30, 45, 120]) {
      const g = rigidMotionGroups(await runMotion(drive(3), geo, study(steps)));
      const path = (id: string) => g.moving.find((x) => x.ids.includes(id))!.path!;
      expect(path("Motor"), `${steps} kroků`).toBeCloseTo(3888, 2);
      expect(path("Pastorek"), `${steps} kroků`).toBeCloseTo(3 * 3888, 1);
    }
  });
  it("mezipolohy pro spojitou kontrolu mezi kroky se dopočtou i nad 180° za krok", async () => {
    let bad = 0;
    let n = 0;
    await runMotion(drive(3), geo, study(10), {
      between: async (row, prev, poseAt) => {
        if (!prev) return;
        for (const q of [0.25, 0.5, 0.9]) {
          const tm = prev.t + (row.t - prev.t) * q;
          const p = poseAt(tm);
          n++;
          if (!p) bad++;
          else {
            const want = (3888 * tm) % 360;
            const d = rotationAngleDeg(p.place.Motor.rotation, [0, 0, want]);
            if (d > 0.01) bad++;
          }
        }
      },
    });
    expect(n).toBe(30);
    expect(bad).toBe(0);
  });
});

/** kliky a posuvný výstup: klika r = 40 na motoru, ojnice 100, píst vedený osou X → zdvih 80 mm */
const G2: Record<string, Record<string, FaceGeo>> = {
  Rám: { f0: cyl([0, 0, 0]), f1: plane([0, 0, 10], Z), f2: cyl([0, 0, 15], [1, 0, 0]) },
  Klika: { f0: cyl([0, 0, 0]), f1: plane([0, 0, 0], [0, 0, -1]), f2: cyl([40, 0, 0]) },
  Ojnice: { f0: cyl([0, 0, 0]), f1: cyl([100, 0, 0]), f2: plane([0, 0, 0], [0, 0, -1]) },
  Píst: { f0: cyl([0, 0, 0], [1, 0, 0]), f1: cyl([0, 0, 0], Z), f2: plane([0, 0, 0], Z) },
};
const geo2: GeoProvider = (r) => G2[r.compId]?.[`f${r.face}`] ?? null;
function crank(): CadDoc {
  const mates: Mate[] = [
    { id: "cm", type: "concentric", a: f("Klika", 0), b: f("Rám", 0) },
    { id: "pm", type: "mate", a: f("Klika", 1), b: f("Rám", 1) },
    { id: "c1", type: "concentric", a: f("Ojnice", 0), b: f("Klika", 2) },
    { id: "p1", type: "coincident", a: f("Ojnice", 2), b: f("Klika", 1) },
    { id: "c2", type: "concentric", a: f("Ojnice", 1), b: f("Píst", 1) },
    { id: "c3", type: "concentric", a: f("Píst", 0), b: f("Rám", 2) },
  ];
  return { ...emptyDoc("Klikový mechanismus"), kind: "assembly", components: [comp("Rám", P(), true), comp("Klika", P([0, 0, 10])), comp("Ojnice", P([40, 0, 10])), comp("Píst", P([140, 0, 15]))], mates };
}
const span = (r: MotionResult, id: string) => {
  const x = r.steps.map((s) => s.place[id].position[0]);
  return Math.max(...x) - Math.min(...x);
};

describe("N22-02 krajní polohy zdvihu", () => {
  const lin = (): CadDoc => ({
    ...emptyDoc("Lis"),
    kind: "assembly",
    components: [comp("Rám", P(), true), comp("Píst", P([0, 0, 15]))],
    mates: [{ id: "c3", type: "concentric", a: f("Píst", 0), b: f("Rám", 2) }],
  });
  for (const steps of [1, 3, 7, 11, 36, 104])
    it(`zdvih 80 mm při ${steps} krocích`, async () => {
      const back = await runMotion(lin(), geo2, { motors: [{ id: "m", kind: "linear", mate: "c3", from: 0, to: 80, back: true }], duration: 1, steps });
      expect(span(back, "Píst")).toBeCloseTo(80, 6);
      const legs = await runMotion(lin(), geo2, { motors: [{ id: "m", kind: "linear", mate: "c3", from: 0, to: 0, keys: [{ t: 0, v: 0 }, { t: 0.317, v: 80 }, { t: 1, v: 0 }] }], duration: 1, steps });
      expect(span(legs, "Píst")).toBeCloseTo(80, 6);
      expect(legs.steps.map((s) => s.i)).toEqual(legs.steps.map((_, i) => i));
    });
  for (const [steps, turns] of [[7, 1], [11, 1], [13, 3], [104, 3]] as const)
    it(`klika r = 40: zdvih pístu 80 mm při ${steps} krocích a ${turns} ot`, async () => {
      const r = await runMotion(crank(), geo2, { motors: [{ id: "m", kind: "rotary", mate: "cm", from: 25, to: 25 + turns * 360 }], duration: 1, steps });
      expect(r.conflictSteps).toBe(0);
      expect(span(r, "Píst")).toBeCloseTo(80, 3);
    });
  it("lineární pohon bez zlomů: časová osa beze změny (36 kroků)", async () => {
    const r = await runMotion(lin(), geo2, { motors: [{ id: "m", kind: "linear", mate: "c3", from: 0, to: 80 }], duration: 1, steps: 36 });
    expect(r.steps.length).toBe(37);
    expect(r.steps.some((s) => s.extra)).toBe(false);
  });
});
