/** LT28-04: vodič a jištění – proti veřejně známým mezím (1,13 / 1,45 / 2,55 × In, k = 115 pro měď s PVC), ne proti vlastnímu výpočtu. */
import { describe, expect, it } from "vitest";
import { parseCircuitLine } from "./parse";
import { tripBand, TripWatch } from "./protect";
import { solveCircuit } from "./solve";
import { judge } from "./text";
import { adiabaticK, freeAir, perMetre } from "./wire";

const run = (t: string) => solveCircuit(parseCircuitLine(`obvod ${t}`)!.net);
const state = (t: string, id: string) => run(t).checks.find((c) => c.id === id)?.state;

describe("vodič", () => {
  it("odpor: 1 km mědi 1 mm² má při 20 °C 17,24 Ω (1/58), při 70 °C o 19,65 % víc", () => {
    expect(1000 * perMetre(1, "Cu", 20)).toBeCloseTo(17.241, 2);
    expect(perMetre(1, "Cu", 70) / perMetre(1, "Cu", 20)).toBeCloseTo(1.1965, 4);
  });
  it("součinitel k pro zkrat 70 → 160 °C: měď 115, hliník 76 (běžně uváděné hodnoty)", () => {
    expect(Math.abs(adiabaticK("Cu", 70) / 115 - 1)).toBeLessThan(0.02);
    expect(Math.abs(adiabaticK("Al", 70) / 76 - 1)).toBeLessThan(0.03);
  });
  it("jediný vodič 25 mm² volně ve vzduchu 30 °C: běžně se uvádí kolem 140 A", () => {
    expect(Math.abs(freeAir(25, "Cu", 30) / 140 - 1)).toBeLessThan(0.15);
    expect(freeAir(2.5, "Cu", 30)).toBeGreaterThan(freeAir(2.5, "Cu", 50));
    expect(freeAir(2.5, "Al", 30)).toBeLessThan(freeAir(2.5, "Cu", 30));
  });
});

describe("jistič a pojistka", () => {
  it("jistič: 1,13 × drží, 1,45 × vypne do hodiny, 2,55 × za 1 až 60 s, zkratová spoušť podle charakteristiky", () => {
    expect(tripBand("B", 16, 1.13 * 16)).toEqual({ fast: Infinity, slow: Infinity });
    expect(tripBand("B", 16, 1.46 * 16).slow).toBeLessThan(3600);
    const b = tripBand("C", 16, 2.55 * 16);
    expect(b.fast).toBeCloseTo(1, 6);
    expect(b.slow).toBeCloseTo(60, 6);
    for (const [t, lo, hi] of [["B", 3, 5], ["C", 5, 10], ["D", 10, 20]] as const) {
      expect(tripBand(t, 10, (lo - 0.01) * 10).fast).toBeGreaterThan(0.05);
      expect(tripBand(t, 10, hi * 10).slow).toBeLessThanOrEqual(0.1);
      // stejnosměrný proud nemá špičku √2
      expect(tripBand(t, 10, hi * 10, true).slow).toBeGreaterThan(0.1);
    }
  });
  it("pojistka gG: 1,25 × drží, 1,6 × do hodiny, čas s proudem klesá a nejdřív je vždy před nejpozději", () => {
    expect(tripBand("gG", 32, 1.25 * 32).fast).toBe(Infinity);
    expect(tripBand("gG", 32, 1.6001 * 32).slow).toBeLessThanOrEqual(3600);
    let last = Infinity;
    for (let r = 1.7; r < 40; r *= 1.1) {
      const b = tripBand("gG", 32, r * 32);
      expect(b.fast).toBeLessThan(b.slow);
      expect(b.slow).toBeLessThan(last);
      last = b.slow;
    }
  });
  it("sledování v čase: stálý proud 2,55 × In dá totéž co vzorec; zkrat nejpozději za 0,1 s", () => {
    const w = new TripWatch("B", 16);
    for (let k = 1; k <= 700; k++) w.step(k * 0.1, 0.1, 40.8, 40.8);
    expect(Math.abs(w.fast - 1)).toBeLessThan(0.11);
    expect(Math.abs(w.slow - 60)).toBeLessThan(0.11);
    const z = new TripWatch("B", 16);
    for (let k = 1; k <= 10; k++) z.step(k * 1e-3, 1e-3, 200, 200);
    expect(z.slow).toBeLessThanOrEqual(0.102);
  });
});

describe("posouzení obvodu", () => {
  const net = (o: { Ri?: string; S?: string; F?: string; Iz?: string; load?: string }) => `U1 L N 230 V 50 Hz Ri ${o.Ri ?? "0,2"}; F1 L A ${o.F ?? "B16"}; W1 A K 2x25 m ${o.S ?? "2,5"} mm2 ${o.Iz ?? "Iz 21 A"}; R1 K N ${o.load ?? "2 kW"} 230 V; dovoleno 3 %; zkrat K`;
  it("vyhovující obvod; zkratový proud = U/(Ri + R vedení) ručně", () => {
    const r = run(net({}));
    expect(judge(r).state).toBe("ok");
    const R = 0.2 + (50 * 1.1965) / 58 / 2.5;
    expect(Math.abs(r.short!.i / (230 / R) - 1)).toBeLessThan(1e-3);
    expect(r.doubts).toEqual([]);
  });
  it("co nevyhovuje, závěr pojmenuje: úbytek, přetížený vodič, pomalé vypnutí, vypínání za provozu", () => {
    expect(judge(run(net({ S: "1,5", Iz: "Iz 16 A", load: "3,5 kW" }))).text).toMatch(/NEVYHOVUJE: .*úbytek ve vedení k uzlu K/);
    expect(state(net({ S: "1,5", Iz: "Iz 14 A" }), "wire.W1")).toBe("bad");
    expect(state(net({ Ri: "3" }), "short")).toBe("bad");
    expect(state(net({ F: "B6" }), "fuse.F1")).toBe("bad");
    expect(state(net({ Iz: "" }), "wire.W1")).toBe("warn");
  });
  it("zdroj bez vnitřního odporu: zkrat je jen orientační", () => {
    expect(judge(run(net({ Ri: "0" }))).text).toMatch(/orientační.*vnitřní odpor/);
  });
  it("rozběh motoru 7 × In: jistič B vypne, D drží", () => {
    const m = (f: string) => `G1 L1 L2 L3 N 400 V 50 Hz; F1 L1,L2,L3 A,B,C ${f}; M1 A B C async 4 kW 400 V 8,2 A 1440 ot/min cos 0,83 rozběh 7`;
    expect(state(m("B10"), "start.F1")).toBe("bad");
    expect(state(m("D10"), "start.F1")).toBe("warn");
  });
  it("jistič v průběhu: zkrat od 5 ms vypne a průběhy po vypnutí neplatí", () => {
    const r = run("U1 L N 230 V 50 Hz Ri 0,5; F1 L A B16; R1 A N 23; S1 A N sepnout 5 ms; čas 200 ms");
    expect(r.checks.find((c) => c.id === "fuse.F1")).toMatchObject({ state: "bad" });
    expect(r.fuses[0].trips!.slow).toBeLessThan(0.12);
  });
});
