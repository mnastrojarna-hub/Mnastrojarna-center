/** LT28-19: charakteristika tabulkou s jednotkou vstupu i výstupu a tlumič s druhou mocninou rychlosti; čísla jsou uzavřené vzorce. */
import { describe, expect, it } from "vitest";
import { parseSystemLine } from "./parse";
import { runSystem } from "./run";
import { Sim } from "./sim";

const end = (t: string, key: string): number => {
  const p = parseSystemLine(t)!;
  const q = new Sim(p.sys, { tol: 1e-7 });
  q.advance(p.sys.time);
  return q.get(key);
};
describe("tabulka a kvadratický tlumič s jednotkami", () => {
  it("vstup v mm a síla v kN dají pružinu: x = v/ω·sin ωt", () => {
    // 100 kN na 100 mm = 1e6 N/m, 100 kg → ω = 100 rad/s
    const x = end("soustava M = hmota 100 kg rychlost 2 m/s; F = tabulka M.x mm -100:100 0:0 100:-100 kN; Z = síla M F; čas 0.01 s", "M.x");
    expect(x).toBeCloseTo((2 / 100) * Math.sin(1), 6);
  });
  it("tlumič kNs2/m2 je kvadratický i bez slova: v = v0/(1 + c·v0·t/m)", () => {
    const v = (u: string) => end(`soustava M = hmota 1000 kg rychlost 3 m/s; B = tlumič M ${u}; čas 0.5 s`, "M.v");
    expect(v("2 kNs2/m2")).toBeCloseTo(3 / (1 + (2000 * 3 * 0.5) / 1000), 5);
    expect(v("2000 kvadratický")).toBeCloseTo(v("2 kNs²/m²"), 9);
    expect(v("2 kNs/m")).toBeCloseTo(3 * Math.exp(-1), 5);
  });
  it("síla pružiny a tlumiče má jednotku, moment na rotoru taky", () => {
    const r = runSystem(parseSystemLine("soustava M = hmota 2 kg; K = pružina M 800 N/m předpětí 40 N; B = tlumič M 8 Ns/m; R = setrvačník 0.01 kgm2; Z = moment R 0.5 Nm; f = K.F + 5 N; čas 0.1 s; sleduj K.F B.F Z.F f")!);
    expect(r.kv).toMatch(/y1\.end=\S+N /);
    expect(r.kv).toMatch(/y3\.end=0\.5Nm /);
    expect(() => runSystem(parseSystemLine("soustava M = hmota 2 kg; K = pružina M 800 N/m; f = K.F + 5 mm; čas 0.1 s")!)).toThrow(/K\.F je v N/);
  });
  it("jednotka tabulky nesouhlasí se vstupem: chyba řekne co a co s tím", () => {
    expect(() => runSystem(parseSystemLine("soustava M = hmota 1 kg; F = tabulka M.x bar 0:0 1:1 N; Z = síla M F; čas 1 s")!)).toThrow(/M\.x je v m, ale tabulka v Pa.*napiš jednotku/s);
  });
});
