/** KT28: klikové ústrojí poháněné momentem – píst zůstane ve zdvihu, přes úvrati jde spojitě a energie sedí (dřív skočil o 298 mm). */
import { describe, expect, it, vi } from "vitest";
import type { FaceGeo, GeoProvider } from "../mates";
import type { CompInertia } from "../motion-mass";
import { runDynamic, type DynResult } from "../motion-dynamic";
import { dynQualityNotes } from "./dyn-quality";
import { motionVerdict } from "../motion-cache";
import { emptyDoc, type AsmComponent, type CadDoc, type Mate, type MateRef, type MotionStudy, type Placement, type Vec3 } from "../types";

vi.setConfig({ testTimeout: 60000 });
const R = 35.5;
const LR = 120;
const Y: Vec3 = [0, 1, 0];
const cyl = (origin: Vec3, normal: Vec3, radius: number): FaceGeo => ({ kind: "cylinder", origin, normal, radius });
const plane = (origin: Vec3, normal: Vec3): FaceGeo => ({ kind: "plane", origin, normal });
const f = (compId: string, face: number): MateRef => ({ compId, face });
const P = (position: Vec3, rotation: Vec3 = [0, 0, 0]): Placement => ({ position, rotation });
const comp = (id: string, placement: Placement, fixed = false): AsmComponent => ({ id, name: id, source: { kind: "part", doc: emptyDoc(id) }, placement, ...(fixed ? { fixed: true } : {}) });
const box = (mass: number, a: number, b: number, c: number, com: Vec3 = [0, 0, 0]): CompInertia => ({ mass, com, I: [(mass * (b * b + c * c)) / 12, 0, 0, 0, (mass * (a * a + c * c)) / 12, 0, 0, 0, (mass * (a * a + b * b)) / 12] }) as CompInertia;

/** válce pod úhly `tilt` (° od svislice v rovině XZ), klika ve výchozím úhlu `a0`, moment `Nm` na klice */
export function engine(tilt: number[], a0: number, Nm: number, dt: number, T = 0.25) {
  const G: Record<string, Record<string, FaceGeo>> = { B: { f0: cyl([0, 0, 0], Y, 20), f1: plane([0, 0, 0], Y) }, K: { f0: cyl([0, 0, 0], Y, 20), f1: plane([0, 0, 0], Y), f2: cyl([0, 0, R], Y, 15) } };
  const comps = [comp("B", P([0, 0, 0]), true), comp("K", P([0, 0, 0], [0, a0, 0]))];
  const mates: Mate[] = [
    { id: "kc", type: "concentric", a: f("K", 0), b: f("B", 0) },
    { id: "kp", type: "coincident", a: f("K", 1), b: f("B", 1) },
  ];
  const mass: Record<string, CompInertia> = { K: box(4, 80, 40, 80) };
  const rad = Math.PI / 180;
  const pin: Vec3 = [R * Math.sin(a0 * rad), 0, R * Math.cos(a0 * rad)];
  tilt.forEach((deg, i) => {
    const u: Vec3 = [Math.sin(deg * rad), 0, Math.cos(deg * rad)];
    const n: Vec3 = [Math.cos(deg * rad), 0, -Math.sin(deg * rad)];
    const along = pin[0] * u[0] + pin[2] * u[2];
    const side = pin[0] * n[0] + pin[2] * n[2];
    const s = along + Math.sqrt(LR * LR - side * side);
    const at: Vec3 = [u[0] * s, 0, u[2] * s];
    const rod = Math.atan2(at[0] - pin[0], at[2] - pin[2]) / rad;
    G.B[`f${10 + i}`] = cyl([0, 0, 0], u, 46);
    G[`O${i}`] = { f0: cyl([0, 0, 0], Y, 15), f1: cyl([0, 0, LR], Y, 11), f2: plane([0, 0, 0], Y) };
    G[`P${i}`] = { f0: cyl([0, 0, 0], [0, 0, 1], 46), f1: cyl([0, 0, 0], Y, 11), f2: plane([0, 0, 0], Y) };
    comps.push(comp(`O${i}`, P(pin, [0, rod, 0])), comp(`P${i}`, P(at, [0, deg, 0])));
    mates.push(
      { id: `o${i}`, type: "concentric", a: f(`O${i}`, 0), b: f("K", 2) },
      { id: `oy${i}`, type: "coincident", a: f(`O${i}`, 2), b: f("B", 1) },
      { id: `pc${i}`, type: "concentric", a: f(`P${i}`, 0), b: f("B", 10 + i) },
      { id: `pp${i}`, type: "concentric", a: f(`P${i}`, 1), b: f(`O${i}`, 1) },
    );
    mass[`O${i}`] = box(0.45, 30, 20, 150, [0, 0, 50]);
    mass[`P${i}`] = box(0.4, 90, 90, 50);
  });
  const doc: CadDoc = { ...emptyDoc("Klika"), kind: "assembly", components: comps, mates };
  const study: MotionStudy = { steps: Math.round(T / 0.005), duration: T, motors: [], mode: "dynamic", dyn: { dt, gravity: null, loads: [{ mate: "kc", kind: "torque", value: Nm }] } } as MotionStudy;
  const geo: GeoProvider = (r) => G[r.compId]?.[`f${r.face}`] ?? null;
  return { doc, run: () => runDynamic(doc, geo, study, { inertia: (id) => mass[id] ?? null, maxFrames: 100000 }) };
}
/** posun pístu po ose válce a největší skok mezi snímky */
export function travel(r: DynResult, i: number, deg: number) {
  const s = r.steps.map((x) => x.place[`P${i}`].position[0] * Math.sin((deg * Math.PI) / 180) + x.place[`P${i}`].position[2] * Math.cos((deg * Math.PI) / 180));
  return { min: Math.min(...s), max: Math.max(...s), jump: Math.max(...s.slice(1).map((v, k) => Math.abs(v - s[k]))) };
}

describe("klikové ústrojí v dynamice", () => {
  for (const [name, tilt, dt] of [["jeden válec", [0], 0.001], ["V 75° – 1 ms", [-37.5, 37.5], 0.001], ["V 75° – 0,5 ms", [-37.5, 37.5], 0.0005]] as [string, number[], number][])
    it(`${name}: píst v mezích zdvihu, energie = práce momentu`, async () => {
      const r = await engine(tilt, 20, 45, dt).run();
      const e = r.dynamic!.energy;
      const info = JSON.stringify({ t: tilt.map((d, i) => travel(r, i, d)), e, conf: r.conflictSteps, n: r.steps.length, v: r.dynamic!.peaks.P0 });
        tilt.forEach((d, i) => {
        const x = travel(r, i, d);
        expect(x.min, info).toBeGreaterThan(LR - R - 0.01);
        expect(x.max, info).toBeLessThan(LR + R + 0.01);
      });
      expect(r.conflictSteps).toBe(0);
      expect(r.dynamic!.sub?.max ?? 1, info).toBeGreaterThan(1);
      expect(r.dynamic!.sub?.coarse, info).toBeUndefined();
      expect(e.drift ?? 1, info).toBeLessThan(0.005);
    });
  it("krok hrubý i po dělení: výsledek se nikdy neohlásí jako v pořádku", async () => {
    const e = engine([0], 20, 45000, 0.001, 0.02);
    const r = await e.run();
    expect(r.dynamic!.sub?.coarse).toBeTruthy();
    expect(dynQualityNotes(r).map((x) => x.code)).toEqual(["motion.step-coarse"]);
    expect(motionVerdict(r, e.doc).state).toBe("conflict");
  });
});
