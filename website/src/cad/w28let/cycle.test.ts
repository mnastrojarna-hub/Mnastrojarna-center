import { describe, expect, it } from "vitest";
import { isa } from "./atmos";
import { makeDeck, readCycle } from "./cycle";
import { engine } from "../w28stroje/engine";
import { flightEngine } from "../w28stroje/flight";
import { parseTurboLine } from "../w28stroje/parse";
import { runTurbo } from "../w28stroje/run";
import { runCockpit } from "../w28kabina/run";
import { parseCockpitLine } from "../w28kabina/parse";
import { parseFlightLine } from "./parse";
import { runFlight } from "./run";

const CASES = ["průtok 1100 kg/s obtok 5 dmychadlo 1.6 stlačení 25 teplota 1500 K", "průtok 120 kg/s obtok 8 dmychadlo 1.5 stlačení 35 teplota 1650 K; návrh výška 10000 m Mach 0.8"];
it("tabulka motoru se drží přímého oběhu v tahu, palivu i otáčkách", () => {
  for (const text of CASES) {
    const e = readCycle(text).cycle;
    const g = engine(e);
    const [d, f] = [makeDeck(e), flightEngine(g)];
    const w = [0, 0, 0];
    for (const [h, M, dT] of [[0, 0, 0], [0, 0.2, 15], [1500, 0.33, 0], [3000, 0.457, 0], [7000, 0.62, -10], [10500, 0.78, 0], [11000, 0.8, 0], [12500, 0.85, 5]]) {
      const air = isa(h, dT);
      const V = M * air.a;
      const top = f.thrustMax(air, V);
      w[0] = Math.max(w[0], Math.abs(d.thrust(air, V) / top - 1));
      for (const s of [0.2, 0.5, 0.77, 1]) {
        w[1] = Math.max(w[1], Math.abs(d.burn(air, V, s) / f.burn(air, V, s * top) - 1));
      }
      w[2] = Math.max(w[2], Math.abs(d.spin(air, V, 1)[0] / (g.at(air, V, 1).N1 / 100) - 1));
    }
    expect(Math.max(...w)).toBeLessThan(0.01);
  }
});

describe("motor ze stroje v letu a v kabině", () => {
  const C = "motor stroj [průtok 1100 kg/s obtok 5 dmychadlo 1.6 stlačení 25 teplota 1500 K]";
  const go = (t: string) => runFlight(parseFlightLine(t)!);
  const val = (t: string, k: string) => Number(new RegExp(`(?:^| )${k.replace(".", "\\.")}="?([\\d.]+)`).exec(t)![1]);
  it("motor zadaný tahem dává stejná čísla jako dřív", () => {
    const k = go("let ukázka; výška 11 km; rychlost M 0.8").kv;
    expect(k).toContain('throttle="84.908%"');
    expect(k).toContain("flow=2.54607kg/s");
  });
  it("tah v cestovním letu je stejný, plyn a spotřeba jsou z oběhu", () => {
    const k = go(`let ukázka; ${C}; výška 11 km; rychlost M 0.8`).kv;
    expect(val(k, "thrust")).toBeCloseTo(117.962, 2);
    const p = parseFlightLine(`let ukázka; ${C}; výška 11 km; rychlost M 0.8`)!.job.plane;
    expect(p.engines).toHaveLength(2);
    // nezávisle: přímý výpočet stroje ve stejném bodě
    const e = flightEngine(engine(p.engines[0].cycle!));
    const V = 0.8 * isa(11_000).a;
    const share = (117_962 / 2 / e.thrustMax(isa(11_000), V) - e.idle) / (1 - e.idle);
    expect(val(k, "throttle") / 100).toBeCloseTo(share, 2);
    expect(val(k, "flow") / (2 * e.burn(isa(11_000), V, 117_962 / 2))).toBeCloseTo(1, 1);
  });
  it("záznam má otáčky jen u motoru ze stroje a zadání projde do vlákna", () => {
    const r = go(`let ukázka; ${C}; výška 3 km; rychlost 150 m/s; plyn 90 % v 1 s; čas 5 s; sleduj fan1 core1`);
    expect(val(r.kv, "fan1.end")).toBeGreaterThan(val(r.kv, "fan1.start"));
    expect(() => go("let ukázka; výška 3 km; rychlost 150 m/s; čas 5 s; sleduj fan1")).toThrow(/otáčky motoru 1/);
    const cmd = parseFlightLine(`let ukázka; ${C}; výška 3 km`)!;
    expect(structuredClone(cmd)).toEqual(cmd);
  }, 30_000);
  it("kabina ukáže N1 a N2, při výpadku klesnou", () => {
    const r = runCockpit(parseCockpitLine(`kabina ukázka; ${C}; výška 3 km; rychlost 150 m/s; výpadek motor 1 v 2 s; odečet 1 12 s`)!);
    expect(val(r.says[1].kv, "eng1.n1")).toBeGreaterThan(50);
    expect(val(r.says[2].kv, "eng1.n1")).toBeLessThan(20);
    expect(val(r.says[2].kv, "eng2.n1")).toBeGreaterThan(50);
  }, 30_000);
  it("výsledek stroje jde vložit do letu", () => {
    const h = runTurbo(parseTurboLine("stroj motor průtok 1100 kg/s obtok 5 dmychadlo 1.6 stlačení 25 teplota 1500 K let výška 11 km mach 0.8 graf")!).hand;
    expect(h[0].line).toBe("motor stroj [průtok 1100 kg/s obtok 5 dmychadlo 1.6 stlačení 25 teplota 1500 K]");
  });
});
