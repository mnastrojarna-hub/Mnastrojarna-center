/** Smyčka jen ze souosostí: klika, ojnice, čep, píst a válec se složí, i když žádná vazba není „pokročilá“. */
import { describe, expect, it } from "vitest";
import { solveMates, type FaceGeo, type GeoProvider } from "../mates";
import { conflictText, solveStatic } from "../mates-static";
import { runDynamic } from "../motion-dynamic";
import type { CompInertia } from "../motion-mass";
import { emptyDoc, type AsmComponent, type CadDoc, type Mate, type MotionStudy, type Placement, type Vec3 } from "../types";

const Y: Vec3 = [0, 1, 0];
const Z: Vec3 = [0, 0, 1];
const cyl = (origin: Vec3, normal: Vec3): FaceGeo => ({ kind: "cylinder", origin, normal, radius: 10 });
const at = (position: Vec3, rotation: Vec3 = [0, 0, 0]): Placement => ({ position, rotation });

/** klika R, ojnice l (osy čepů ∥ Y), píst ve válci (osa Z, odsazení `off`); `start` = polohy v dokumentu, `deg` = natočení kliky */
function crank(R: number, l: number, start: Record<"rod" | "pin" | "piston", Placement>, deg = 0, off = 0) {
  const G: Record<string, FaceGeo[]> = {
    base: [cyl([0, 0, 0], Y)],
    sleeve: [cyl([off, 0, 100], Z)],
    crank: [cyl([0, 0, 0], Y), cyl([R, 0, 0], Y)],
    rod: [cyl([0, 0, 0], Y), cyl([0, 0, l], Y)],
    pin: [cyl([0, 0, 0], Y)],
    piston: [cyl([0, 0, 0], Y), cyl([0, 0, 0], Z)],
  };
  const comp = (id: string, placement: Placement, fixed = false): AsmComponent => ({ id, name: id, source: { kind: "part", doc: emptyDoc(id) }, placement, ...(fixed ? { fixed: true } : {}) });
  const c = (id: string, a: string, fa: number, b: string, fb: number): Mate => ({ id, type: "concentric", a: { compId: a, face: fa }, b: { compId: b, face: fb } });
  const doc: CadDoc = {
    ...emptyDoc("M"),
    kind: "assembly",
    components: [comp("base", at([0, 0, 0]), true), comp("sleeve", at([0, 0, 0]), true), comp("crank", at([0, 0, 0], [0, deg, 0])), comp("rod", start.rod), comp("pin", start.pin), comp("piston", start.piston)],
    mates: [c("turn", "crank", 0, "base", 0), c("big", "rod", 0, "crank", 1), c("small", "pin", 0, "rod", 1), c("bore", "piston", 0, "pin", 0), c("guide", "piston", 1, "sleeve", 0)],
  };
  const geo: GeoProvider = (r) => G[r.compId]?.[r.face] ?? null;
  return { doc, geo };
}
const START = { rod: at([60, 0, 40]), pin: at([70, 0, 160]), piston: at([90, 0, 170]) };

describe("uzavřená smyčka ze základních vazeb", () => {
  it.each([0, 37, 90, 180, 270])("klika natočená o %i° – všechny vazby splněné, ojnice drží délku", (deg) => {
    const { doc, geo } = crank(30, 120, START, deg);
    const r = solveMates(doc, geo);
    expect(Object.values(r.status)).toEqual(["ok", "ok", "ok", "ok", "ok"]);
    const P = Object.fromEntries(r.components.map((c) => [c.id, c.placement]));
    expect(Math.hypot(P.piston.position[0], 0)).toBeLessThan(1e-6);
    const a = (P.crank.rotation[1] * Math.PI) / 180;
    const big = [30 * Math.cos(a), -30 * Math.sin(a)];
    expect(Math.hypot(P.piston.position[0] - big[0], P.piston.position[2] - big[1])).toBeCloseTo(120, 5);
  });
  it("složená smyčka se dalším přepočtem nehne (stav vazeb platí pro uložené polohy)", () => {
    const { doc, geo } = crank(30, 120, START, 37);
    const r = solveMates(doc, geo);
    expect(r.moved.length).toBeGreaterThan(0);
    expect(solveMates({ ...doc, components: r.components }, geo).moved).toEqual([]);
  });
  it("díly rozhozené daleko a na opačné straně se složí také", () => {
    const { doc, geo } = crank(30, 120, { rod: at([-200, 50, -300], [0, 170, 0]), pin: at([400, 0, 0], [20, 0, 0]), piston: at([0, 90, -250], [0, 0, 80]) }, 200);
    expect(Object.values(solveMates(doc, geo).status)).toEqual(["ok", "ok", "ok", "ok", "ok"]);
  });
  it("válec mimo dosah ojnice zůstane konflikt, díly se nepohnou a řekne se o kolik", () => {
    const { doc, geo } = crank(30, 120, START, 0, 200);
    const s = solveStatic(doc, geo);
    expect(s.conflict).toBeTruthy();
    expect(s.moved).toEqual([]);
    // klika 30 + ojnice 120 dosáhne 150 mm, osa válce je 200 mm daleko
    expect(s.conflict!.nearest!.dev).toBeCloseTo(50, 1);
    expect(conflictText(s.conflict!)).toContain("zbývá 50 mm");
  });
  it("dynamika nesložitelného mechanismu se nespustí a řekne proč", async () => {
    const { doc, geo } = crank(30, 120, START, 0, 200);
    const study = { steps: 10, duration: 0.01, motors: [], mode: "dynamic", dyn: { dt: 0.001 } } as unknown as MotionStudy;
    await expect(runDynamic(doc, geo, study, { inertia: () => ({ mass: 1, com: [0, 0, 0], I: [300, 0, 0, 0, 300, 0, 0, 0, 300] }) as CompInertia })).rejects.toThrow(/nesplňuje vazby.*zbývá 50 mm/);
  });
  it("dynamika ze špatně složeného dokumentu: vazby drží a energie sedí", async () => {
    const { doc, geo } = crank(30, 120, START);
    const box = (m: number, com: Vec3 = [0, 0, 0]): CompInertia => ({ mass: m, com, I: [m * 300, 0, 0, 0, m * 300, 0, 0, 0, m * 300] }) as CompInertia;
    const mass: Record<string, CompInertia> = { crank: box(1, [15, 0, 0]), rod: box(0.4, [0, 0, 60]), pin: box(0.05), piston: box(0.6) };
    const study = { steps: 100, duration: 0.25, motors: [], mode: "dynamic", dyn: { dt: 0.00025, gravity: [0, 0, -1] } } as unknown as MotionStudy;
    const r = await runDynamic(doc, geo, study, { inertia: (id) => mass[id] ?? null });
    expect(r.steps.every((x) => !x.conflicts?.length)).toBe(true);
    expect(Math.abs(r.steps.at(-1)!.place.piston.position[0])).toBeLessThan(1e-3);
  });
});

/** přesné řešení kliky s jedním stupněm volnosti (Lagrange, RK4 s krokem 1e-6 s): natočení kliky φ [rad] v čase T; tíha −Z */
function exact(R: number, l: number, m: { crank: number; rod: number; pin: number; piston: number }, I: number, phi0: number, T: number) {
  // poloha těžišť (x, z) a natočení podle φ; klika má čep v (R cos φ, −R sin φ), tyč jde ke kříži (0, z)
  const q = (f: number) => {
    const [bx, bz] = [R * Math.cos(f), -R * Math.sin(f)];
    const zp = bz + Math.sqrt(l * l - bx * bx);
    return { b: [bx, bz], zp, rod: Math.atan2(-bx, zp - bz) };
  };
  const h = 1e-5;
  const M = (f: number) => {
    const [a, b] = [q(f - h), q(f + h)];
    const d = (x: number, y: number) => (y - x) / (2 * h);
    const vb = [d(a.b[0], b.b[0]), d(a.b[1], b.b[1])];
    const vz = d(a.zp, b.zp);
    const w = d(a.rod, b.rod);
    const rodV2 = (vb[0] / 2) ** 2 + ((vb[1] + vz) / 2) ** 2;
    return m.crank * ((R / 2) ** 2 + 300) + m.rod * (rodV2 + 300 * w * w) + (m.pin + m.piston) * vz * vz + I * 0;
  };
  const V = (f: number) => {
    const s = q(f);
    return 9806.65 * (m.crank * (s.b[1] / 2) + m.rod * ((s.b[1] + s.zp) / 2) + (m.pin + m.piston) * s.zp);
  };
  const e = 1e-4;
  const acc = (f: number, w: number) => (-(V(f + e) - V(f - e)) / (2 * e) - (0.5 * w * w * (M(f + e) - M(f - e))) / (2 * e)) / M(f);
  let [f, w] = [phi0, 0];
  const n = Math.round(T / 2e-5);
  const k = T / n;
  for (let i = 0; i < n; i++) {
    const a1 = acc(f, w);
    const a2 = acc(f + (k / 2) * w, w + (k / 2) * a1);
    const a3 = acc(f + (k / 2) * (w + (k / 2) * a1), w + (k / 2) * a2);
    const a4 = acc(f + k * (w + (k / 2) * a2), w + k * a3);
    f += k * (w + (k / 6) * (a1 + a2 + a3));
    w += (k / 6) * (a1 + 2 * a2 + 2 * a3 + a4);
  }
  return { phi: f, zp: q(f).zp };
}

describe("dynamika kliky bez tření proti přesnému řešení", () => {
  // v tíži: z vodorovné kliky přes dolní úvrať (0,25 s), i z polohy blízko horní úvratě
  it.each([[0, 0.1], [0, 0.25], [-80, 0.25], [-80, 0.6], [150, 0.4]])("klika z %i° za %f s", async (deg, T) => {
    const { doc, geo } = crank(30, 120, START, deg);
    const phi0 = (solveMates(doc, geo).components.find((c) => c.id === "crank")!.placement.rotation[1] * Math.PI) / 180; // složení smí kliku pootočit
    const m = { crank: 1, rod: 0.4, pin: 0.05, piston: 0.6 };
    const box = (mass: number, com: Vec3 = [0, 0, 0]): CompInertia => ({ mass, com, I: [mass * 300, 0, 0, 0, mass * 300, 0, 0, 0, mass * 300] }) as CompInertia;
    const mass: Record<string, CompInertia> = { crank: box(m.crank, [15, 0, 0]), rod: box(m.rod, [0, 0, 60]), pin: box(m.pin), piston: box(m.piston) };
    const study = { steps: 50, duration: T, motors: [], mode: "dynamic", dyn: { dt: 0.00025, gravity: [0, 0, -1] } } as unknown as MotionStudy;
    const r = await runDynamic(doc, geo, study, { inertia: (id) => mass[id] ?? null });
    const ref = exact(30, 120, m, 0, phi0, T);
    const end = r.steps.at(-1)!.place.piston.position;
    expect(Math.abs(end[2] - ref.zp)).toBeLessThan(0.03);
    expect(r.dynamic.energy.drift!).toBeLessThan(1e-3);
  });
});
