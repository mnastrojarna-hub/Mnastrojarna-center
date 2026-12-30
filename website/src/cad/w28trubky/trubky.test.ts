/** TR28-01: ohýbaná trubka – dráha, přesný objem, chyby, příkaz cs / en / de. */
import { describe, expect, it } from "vitest";
import { runReal, texts } from "../w26drobnosti/real-run";
import { parsePath, tubePath } from "./path";
import { tubeSpec } from "./spec";
import { bentTubeLine } from "./text";

const CMD = "trubka ohýbaná 55 47 r 80 body 0 0 0; 0 0 300; 200 0 300; 200 250 400 r 60";

describe("TR28-01 dráha", () => {
  it("rozvinutá délka = rovné kusy + R·úhel; ohyb začíná tečně", () => {
    const p = tubePath(parsePath("0 0 0; 0 0 200; 200 0 200"), 60, 30);
    expect(p.length).toBeCloseTo(140 + 140 + (60 * Math.PI) / 2, 9);
    expect(p.segs.map((s) => s.kind)).toEqual(["line", "bend", "line"]);
    const b = p.segs[1];
    if (b.kind !== "bend") throw new Error("ohyb");
    [60, 0, 140].forEach((x, i) => expect(b.center[i]).toBeCloseTo(x, 9));
  });
  it("bod na přímce není ohyb; vlastní poloměr platí jen pro svůj bod", () => {
    expect(tubePath(parsePath("0 0 0; 50 0 0; 100 0 0"), 60, 30)).toMatchObject({ bends: 0, length: 100 });
    const p = tubePath(parsePath("0 0 0; 0 0 200 r 40; 200 0 200; 200 0 0"), 60, 30);
    expect(p.segs.filter((s) => s.kind === "bend").map((s) => (s.kind === "bend" ? s.r : 0))).toEqual([40, 60]);
  });
  it("nevyrobitelné zadání řekne kde a proč", () => {
    const f = (t: string, R = 60) => () => tubePath(parsePath(t), R, 30);
    expect(f("0 0 0; 0 0 50; 200 0 50")).toThrow(/Mezi body 1 a 2 .*potřebují 60 mm/);
    expect(f("0 0 0; 0 0 200; 200 0 200", 15)).toThrow(/Poloměr ohybu 15 v bodě 2/);
    expect(f("0 0 0; 0 0 200; 0 0 50")).toThrow(/vrací sama po sobě/);
    expect(f("0 0 0; 0 0")).toThrow(/Bod 2 /);
    expect(f("0 0 0")).toThrow(/aspoň dva body/);
  });
});

describe("TR28-01 příkaz", () => {
  it("cs / en / de dají totéž, čárka s mezerou = středník", () => {
    const want = 'prvek tube.bent outer=30 inner=26.5 radius=60 path="0 0 0; 0 0 200; 200 0 200" mode=new';
    for (const l of ["trubka ohýbaná 30 26,5 r 60 body 0 0 0; 0 0 200; 200 0 200 nové", "Ohýbaná trubka 30 26.5 r60 body 0 0 0, 0 0 200, 200 0 200 nové", "bent-tube 30 26.5 r 60 points 0 0 0; 0 0 200; 200 0 200 new", "biegerohr 30 26,5 r 60 punkte 0 0 0; 0 0 200; 200 0 200 neu"])
      expect(bentTubeLine(l), l).toBe(want);
    expect(bentTubeLine('trubka ohýbaná 30 26 r 60 body 0 0 0; 0 0 200; 200 0 200 odebrat název "Svod Žlutý"')).toMatch(/200" mode=cut název="Svod Žlutý"$/);
    expect(() => bentTubeLine("trubka ohýbaná 30 26 r 60 body 0 0 0; 0 0 200 cosi")).toThrow(/neznámé slovo „cosi“/);
    expect(bentTubeLine("trubka 30 20 50")).toBeNull();
    expect(() => bentTubeLine("trubka ohýbaná 30 20")).toThrow(/chybí rozměry nebo body/);
  });
  it("jádro: přesný objem prostorové trubky, platné těleso, rozvinutá délka ve výpisu", async () => {
    const r = await runReal(`nový díl "Výfuk"\n${CMD}\nmateriál nerez\nstav`);
    const all = texts(r).join("\n");
    const L = tubePath(parsePath(CMD.split("body ")[1]), 80, 55).length;
    const V = (Math.PI / 4) * (55 ** 2 - 47 ** 2) * L; // Pappus: ohyb i rovný kus = plocha řezu × délka osy
    const m = /V[= ]([\d.,]+) ?cm/.exec(all);
    expect(all).not.toMatch(/✗/);
    expect(m, all).not.toBeNull();
    expect(parseFloat(m![1].replace(",", "."))).toBeCloseTo(V / 1000, 1);
  });
  it("tabulky zadané přes upravit (seznam řádků) i text dají totéž", () => {
    const a = tubeSpec({ outer: 30, inner: 26, radius: 90, path: "0 0 0; 0 0 300; 300 0 300", holes: "8 100 90 skrz; 6 200 0", sbTest: "90 87; 45 43" }, () => undefined);
    const b = tubeSpec({ outer: 30, inner: 26, radius: 90, path: ["0 0 0", "0 0 300", "300 0 300"], holes: ["8 100 90 skrz", "6 200 0"], sbTest: ["90 87", "45 43"] }, () => undefined);
    expect(b).toEqual(a);
  });
});
