/** RE28-04: řemenový pohon proti dvěma na sobě nezávislým katalogům, normě ISO 5292 a spočítaným příkladům z katalogů. */
import { describe, expect, it } from "vitest";
import { axisOf, geometry, serviceOf, solveBelt, tensionFactor, type BeltIn } from "./belt";
import { HTD_RATING, V_RATING } from "./data";
import { arcFactor, lengthFactor, tPower, vPower, widthFactor } from "./rating";

/** odchylka v % */
const off = (a: number, b: number) => Math.abs(a / b - 1) * 100;

describe("klínové řemeny", () => {
  /** příklad z katalogu: 50 kW, 2400 na 1500 ot/min, XPB, 140/224, osa asi 500 (přesně 1575 mm), c2 1,3 → 5 řemenů 1600 mm */
  const EX: BeltIn = { profile: "XPB", p: 50, n1: 2400, w1: 140, w2: 224, L: 1600, c2: 1.3, load: "medium" };
  it("příklad z katalogu: 5 × XPB 1600, osa 512,4, předpětí 5577 N, za chodu 4985 N", () => {
    const r = solveBelt(EX);
    expect(Math.abs(geometry(140, 224, 500).L - 1575)).toBeLessThan(1);
    expect(r.n).toBe(5);
    expect(off(r.a, 512.4)).toBeLessThan(0.1);
    expect(r.beta).toBeCloseTo(170.6, 1);
    expect(r.v).toBeCloseTo(17.59, 2);
    expect(r.flex).toBeCloseTo(22, 0);
    expect(off(r.c1, 0.98)).toBeLessThan(0.6);
    expect(off(r.c3, 0.87)).toBeLessThan(0.6);
    expect(off(r.one!.lo / r.c1 / r.c3, 15.9)).toBeLessThan(2);
    expect(off(r.fu, 2842)).toBeLessThan(0.1);
    expect(off(r.shaft, 5577)).toBeLessThan(0.5);
    expect(off(r.shaftRun, 4985)).toBeLessThan(0.5);
    expect(off(r.span, 560)).toBeLessThan(0.5);
  });
  it("výkon jednoho řemene sedí na tabulky obou katalogů a počítá se s nižším", () => {
    // [profil, d, n, převod, katalog A, katalog B pro převod 1]
    const T: [keyof typeof V_RATING, number, number, number, number][] = [["SPZ", 100, 1450, 2.48, 2.74], ["A", 100, 1450, 2.11, 2.57], ["A", 90, 950, 1.23, 1.5], ["A", 112, 700, 1.48, 1.76], ["SPC", 280, 950, 20.5, 22.6], ["D", 400, 700, 24, 26.7]];
    for (const [p, d, n, a, b] of T) {
      const q = vPower(p, d, n, 1);
      if (p !== "SPZ" && p !== "SPC" && p !== "D") expect(off(q.lo, a), `${p} A`).toBeLessThan(2.5);
      expect(off(q.hi, b), `${p} B`).toBeLessThan(2.5);
      expect(q.lo).toBeLessThan(q.hi);
    }
  });
  it("opásání podle ISO 5292 a tabulky, délka podle tabulky", () => {
    for (const [b, c] of [[180, 1], [169, 0.97], [157, 0.94], [133, 0.87], [120, 0.82], [99, 0.73]] as const) expect(arcFactor(b)).toBeCloseTo(c, 1.9);
    for (const [L, c] of [[710, 0.85], [1000, 0.91], [1600, 1], [2500, 1.08], [3550, 1.15]] as const) expect(Math.abs(lengthFactor(V_RATING.SPZ, L) - c)).toBeLessThan(0.01);
    for (const [L, c] of [[740, 0.82], [1030, 0.89], [1730, 1], [2530, 1.08]] as const) expect(Math.abs(lengthFactor(V_RATING.A, L) - c)).toBeLessThan(0.015);
  });
  it("předpětí: tabulka prvního katalogu = vzorec druhého (2,5 − c1)/c1", () => {
    for (const b of [180, 165, 150, 135, 120, 105, 95]) expect(off(tensionFactor(b, "light"), (2.5 - arcFactor(b)) / arcFactor(b)), `${b}°`).toBeLessThan(3);
  });
  it("geometrie: osa a délka jsou navzájem inverzní, hranice dotyku", () => {
    for (const [d1, d2, a] of [[100, 100, 300], [125, 250, 500], [90, 500, 350]]) expect(axisOf(d1, d2, geometry(d1, d2, a).L)!).toBeCloseTo(a, 6);
    expect(geometry(100, 100, 300).L).toBeCloseTo(600 + 100 * Math.PI, 9);
    expect(axisOf(200, 200, 700)).toBeNull();
    expect(() => solveBelt({ profile: "SPA", p: 5, n1: 1450, n2: 720, w1: 125, a: 150 })).toThrow(/dotýkaly/);
  });
  it("zadaný počet se zkontroluje a řekne o kolik; bez řemenic je zvolí", () => {
    const bad = solveBelt({ ...EX, count: 4 });
    expect(bad.checks.find((c) => c.id === "power")).toMatchObject({ state: "bad", text: expect.stringMatching(/chybí .* kW – stačilo by 5 řemenů/) });
    const auto = solveBelt({ profile: "SPA", p: 5.5, n1: 1450, n2: 720, a: 500 });
    expect(auto.auto).toMatchObject({ w1: true, w2: true });
    expect(auto.n).toBeLessThanOrEqual(3);
    expect(auto.checks.some((c) => c.state === "bad")).toBe(false);
    expect(off(auto.n2, 720)).toBeLessThan(5);
  });
  it("meze: malá řemenice, rychlost, ohyby, malé opásání", () => {
    const ids = (c: Partial<BeltIn>) => solveBelt({ profile: "SPA", p: 2, n1: 1450, w1: 125, w2: 125, a: 400, ...c }).checks.filter((x) => x.state === "bad").map((x) => x.id);
    expect(ids({})).toEqual([]);
    expect(ids({ w1: 71, w2: 71 })).toContain("small");
    expect(ids({ n1: 7000 })).toContain("speed");
    expect(ids({ profile: "A", n1: 4000, a: 180 })).toContain("flex");
    expect(ids({ w1: 90, w2: 900, a: 520 })).toContain("arc");
  });
  it("převod do rychla: malá je hnaná, přenese totéž co opačný směr", () => {
    const a = solveBelt({ profile: "SPA", p: 5, n1: 1500, w1: 125, w2: 250, a: 500 });
    const b = solveBelt({ profile: "SPA", p: 5, n1: 750, w1: 250, w2: 125, a: 500 });
    expect(b.one!.lo).toBeCloseTo(a.one!.lo, 9);
    expect(b.v).toBeCloseTo(a.v, 9);
    expect(b.n2).toBeCloseTo(1500, 9);
  });
});

describe("ozubené řemeny HTD", () => {
  it("příklad 1: 30 kW, 1440/685, 14M 38/80 zubů, 1778 mm, c2 1,9", () => {
    const r = solveBelt({ profile: "14M", p: 30, n1: 1440, w1: 38, w2: 80, L: 1778, c2: 1.9 });
    expect(off(r.a, 467)).toBeLessThan(0.3);
    expect(r.need).toBeCloseTo(57, 9);
    // katalog: 25,70 · 0,95 = 24,41 kW, násobek šířky 2,33 → 85 mm; nižší řada druhého katalogu chce o stupeň víc
    expect(off(r.one!.lo, 24.41)).toBeLessThan(1.5);
    expect(solveBelt({ profile: "14M", p: 30, n1: 1440, w1: 38, w2: 80, L: 1778, c2: 1.9, width: 85 }).cap).toBeGreaterThan(57 * 0.97);
    expect(r.width).toBe(115);
  });
  it("příklad 2: 60 kW, 1450 ot/min, 14M 56/56 zubů, 3150 mm: 115 mm přenese 118,3 kW a na 126 kW nestačí", () => {
    const r = solveBelt({ profile: "14M", p: 60, n1: 1450, w1: 56, w2: 56, L: 3150, c2: 2.1, width: 115 });
    expect(r.need).toBeCloseTo(126, 9);
    expect(off(r.cap, 118.33)).toBeLessThan(2);
    expect(off(r.a, 1183)).toBeLessThan(0.1);
    expect(r.checks.find((c) => c.id === "power")!.state).toBe("bad");
  });
  it("příklad 3: předpětí a síla na hřídel 11 kW, 38 zubů 8M, k1 1, k2 1,15 → 1875 N, úsek 939 N", () => {
    // Fu = 60·10⁶·P/(t·z·n); stejný vzorec, hodnoty z příkladu: β 173,61°, n 2000… z Fv = k1·k2·Fu·sin(β/2)
    const fu = 1875.48 / 1.15 / Math.sin((173.61 * Math.PI) / 360);
    expect(1875.48 / (2 * Math.sin((173.61 * Math.PI) / 360))).toBeCloseTo(939.2, 1);
    const r = solveBelt({ profile: "8M", p: (fu * 38 * 8 * 1450) / 60e6, n1: 1450, w1: 38, w2: 56, L: 1200, load: "medium" });
    expect(off(r.beta, 173.61)).toBeLessThan(0.05);
    expect(off(r.a, 411.36)).toBeLessThan(0.05);
    expect(r.mesh).toBe(18);
    expect(off(r.fu, fu)).toBeLessThan(0.05);
    expect(r.shaft / (r.k2! * r.fu)).toBeCloseTo(Math.sin((r.beta * Math.PI) / 360), 9);
  });
  it("tabulka: uzly, mezi uzly, mimo katalog; šířka", () => {
    const T = HTD_RATING["8M"];
    expect(tPower(T, 32, 1000)).toBeCloseTo(T.rows.find((r) => r[0] === 1000)![1 + T.z.indexOf(32)], 9);
    expect(tPower(T, 33, 1000)!).toBeGreaterThan(tPower(T, 32, 1000)!);
    expect(tPower(T, 20, 1000)).toBeNull();
    expect(tPower(T, 72, 20_000)).toBeNull();
    expect(tPower(T, 32, 50)!).toBeCloseTo(tPower(T, 32, 100)! / 2, 9);
    expect(widthFactor(T, 20)).toBe(1);
    expect(widthFactor(T, 100)).toBeNull();
  });
  it("tabulky rostou se zuby i otáčkami po vrchol a nemají tiskové skoky", () => {
    for (const [p, T] of Object.entries(HTD_RATING))
      T.rows.forEach((r, i) => T.z.forEach((z, j) => {
        const [a, b, c] = [T.rows[i - 1]?.[j + 1], r[j + 1], T.rows[i + 1]?.[j + 1]];
        if (!a || !b || !c || b < 0.3) return;
        const t = (r[0] - T.rows[i - 1][0]) / (T.rows[i + 1][0] - T.rows[i - 1][0]);
        expect(b / (a + (c - a) * t), `${p} ${z} z ${r[0]}`).toBeGreaterThan(0.93);
        expect(b / (a + (c - a) * t), `${p} ${z} z ${r[0]}`).toBeLessThan(1.16);
      }));
  });
  it("málo zubů v záběru sníží výkon, převod do rychla přidá součinitel", () => {
    const r = solveBelt({ profile: "8M", p: 1, n1: 1450, w1: 22, w2: 112, a: 190 });
    expect(r.mesh!).toBeLessThan(6 + 2);
    expect(solveBelt({ profile: "8M", p: 1, n1: 700, w1: 56, w2: 28, a: 300, c2: 1.5 }).need).toBeCloseTo(1.7, 9);
  });
});

it("provozní součinitel: tabulky a vlastní hodnota", () => {
  expect(serviceOf({ profile: "SPA", load: "light", hours: 8 })).toBe(1);
  expect(serviceOf({ profile: "SPA", load: "extreme", hours: 24, hard: true })).toBe(1.8);
  expect(serviceOf({ profile: "8M", load: "medium", hours: 16 })).toBe(1.7);
  expect(serviceOf({ profile: "8M", c2: 1.25 })).toBe(1.25);
});
