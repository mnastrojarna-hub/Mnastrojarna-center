/** Spojka součinitelů (LT28-08) s letem: tabulka vypočtená vírovou mříží dá v letu tytéž součinitele a letadlo s ní letí. */
import { describe, expect, it } from "vitest";
import { AeroForce, AeroTable } from "./force";
import { isa } from "./atmos";
import { joinAero, type AeroSource } from "./join";
import { TABLES } from "./join.testdata";
import { modesOf, linearize } from "./modes";
import { fly, P, trimmed } from "./job";
import { parseFlightLine } from "./parse";
import { RAD } from "./plane";
import { sample } from "./sample";

const src = TABLES as unknown as AeroSource[];
const { aero, ctrls } = joinAero(src);
describe("tabulka součinitelů do letu", () => {
  it("v jiném stavu (náběh, vybočení, otáčení, výchylky) souhlasí s vlastním čtením tabulky", () => {
    for (const t of TABLES) {
      const { s, v: want } = t.check;
      const f = new AeroForce(new AeroTable(aero));
      const air = isa(3000);
      const V = t.mach * air.a;
      const [a, b] = [s.alpha * RAD, s.beta * RAD];
      const d = s.defl;
      f.run(air, V * Math.cos(a) * Math.cos(b), V * Math.sin(b), V * Math.sin(a) * Math.cos(b), (s.p * 2 * V) / aero.b, (s.q * 2 * V) / aero.c, (s.r * 2 * V) / aero.b,
        // křidélko má v letu opačné znaménko
        { e: d["Výškové kormidlo"] * RAD, a: -d["Křidélko"] * RAD, r: d["Směrové kormidlo"] * RAD, f: 0, s: 0, gear: 0 });
      const Q = 0.5 * air.rho * V * V * aero.S;
      const CL = (f.F[0] * Math.sin(a) - f.F[2] * Math.cos(a)) / Q;
      const near = (x: number, y: number, tol: number, n: string) => expect(Math.abs(x - y), `${n}: ${x} / ${y}`).toBeLessThan(tol);
      near(CL, want.CL, 0.005 * want.CL, "CL");
      // příčné derivace má let z jednoho úhlu náběhu (2°), tabulka je tady čte ve 3°: u šípového křídla je to na stupeň pár procent
      near(f.M[0] / (Q * aero.b), want.Cl, 0.1 * Math.abs(want.Cl), "Cl");
      near(f.M[1] / (Q * aero.c), want.Cm, 0.002, "Cm");
      near(f.M[2] / (Q * aero.b), want.Cn, 3e-4, "Cn"); // součet členů kolem 0,0015, které se skoro ruší
    }
  });
  it("odpor: parabola projde vypočtenými body", () => {
    TABLES.forEach((t, i) => {
      const c = aero.sets[i].c;
      for (const r of t.rows.filter((x) => x.reliable)) expect(Math.abs(c.CD0! + c.CDk1! * r.CL + c.CDk! * r.CL ** 2 - r.CDi - t.cd0)).toBeLessThan(1e-4);
    });
  });
  it("ukázkový drak se součiniteli z mříže se vyváží, je stabilní a autopilot s ním letí", () => {
    const job = parseFlightLine("let ukázka; výška 3 km; rychlost 150 m/s; autopilot výška 3050 m; tlumič vybočení; čas 60 s")!.job;
    const s = sample();
    job.plane = { ...s, aero, ctrls: { ...s.ctrls, ...ctrls } };
    const t = trimmed(job);
    expect(t.alpha / RAD).toBeGreaterThan(0);
    expect(modesOf(linearize(t), t.V).filter((m) => m.l.re > 0.05)).toEqual([]);
    const f = fly(job);
    expect(Math.abs(f.sim.get(`${P}.h`) - 3050)).toBeLessThan(2);
  }, 30_000);
  it("nesmyslnou tabulku odmítne", () => {
    expect(() => joinAero([])).toThrow(/chybí součinitele/);
    expect(() => joinAero([{ ...src[0], format: "x" }])).toThrow(/neznám/);
    expect(() => joinAero([{ ...src[0], beta: 2 }])).toThrow(/bez vybočení/);
    expect(() => joinAero([src[0], { ...src[1], S: 100 }])).toThrow(/různou vztažnou plochu/);
  });
});
