/** LT28-03, PN28-05: příkaz pneumatika od textu po závěr v protokolu; návrh proti ručnímu výpočtu; kroky; odolnost na nesmyslná zadání. */
import { beforeAll, describe, expect, it } from "vitest";
import { MemoryWorkspace } from "@/cad/engine/memory-workspace";
import { realKernel, runReal } from "../w26drobnosti/real-run";
import { cushionLength, design, euler } from "./design";
import { solveCyl } from "./cylinder";
import { parsePneuLine } from "./parse";
import { runPneu } from "./run";

const out = (t: string) => runPneu(parsePneuLine(t)!);
const data = (t: string, k: string) => parseFloat(new RegExp(`(?:^|\\s)${k.replace(/\./g, "\\.")}=(\\S+)`).exec(t)?.[1] ?? "");

describe("návrh válce", () => {
  it("ruční příklad: 500 N, 6 bar, rezerva 30 %, tření 10 % → ⌀40; vzpěr a spotřeba podle vzorců", () => {
    // ⌀32: 0,9·482,5 = 434 N < 500; ⌀40: 0,9·754 = 678,6 N → využití 73,7 % > 70 %; ⌀50: 1060 N → 47,2 %
    const r = design({ f: 500, pull: false, stroke: 0.3, p: 6e5, mass: 0 });
    expect([r.D, r.d, r.norm]).toEqual([0.05, 0.02, "iso15552"]);
    expect(r.use.out).toBeCloseTo(500 / 1060.29, 3);
    expect(design({ f: 500, pull: false, stroke: 0.3, p: 6e5, mass: 0, use: 0.75 }).D).toBe(0.04);
    // Euler: π²·210000·(π·20⁴/64)/600² = 45 217 N (⌀20, vzpěrná délka 600 mm)
    expect(euler(0.02, 0.6)).toBeCloseTo(45_217, -1);
    expect(r.buckling.safety).toBeCloseTo(45_217 / 1178.1, 1);
  });
  it("tah počítá s mezikružím, tíha při svislém vysouvání se přičte, řada ISO 6432 pro malé síly", () => {
    // ⌀32/12: mezikruží 691,2 mm² · 0,6 = 414,7 N − 48,3 N = 366,4 N
    expect(design({ f: 200, pull: true, stroke: 0.1, p: 6e5, mass: 0, D: 0.032 }).force.in).toBeCloseTo(366.4, 0);
    const up = design({ f: 0, pull: false, stroke: 0.1, p: 6e5, mass: 30, angle: 90 });
    expect(up.need.out).toBeGreaterThan(30 * 9.80665);
    expect(design({ f: 50, pull: false, stroke: 0.05, p: 6e5, mass: 0 }).norm).toBe("iso6432");
  });
  it("dlouhý zdvih: vzpěr vynutí větší průměr a řekne to; nesplnitelné zadání nevyhovuje s důvodem", () => {
    const r = design({ f: 300, pull: false, stroke: 1, p: 6e5, mass: 0 });
    expect(r.D).toBeGreaterThan(0.04);
    expect(r.notes.join()).toMatch(/kvůli vzpěru/);
    expect(out("pneumatika návrh síla 60 kN zdvih 200 tlak 6").lines[0]).toMatch(/^NEVYHOVUJE: síla .* nestačí ani s průměrem 320 mm/);
    expect(out("pneumatika návrh síla 100 N zdvih 400 čas 0.1 s tlak 6 hmotnost 50").lines[0]).toMatch(/^NEVYHOVUJE: čas 0,1 s/);
  });
  it("čas: nalezený rozvodič a škrcení dají v simulaci zadaný čas; z návrhu jde spočítat válec se stejným výsledkem", () => {
    const r = out("pneumatika návrh síla 300 N zdvih 200 čas 0.5 s tlak 6 hmotnost 10 cykly 20/min");
    expect(data(r.kv, "time")).toBeGreaterThan(0.47);
    expect(data(r.kv, "time")).toBeLessThan(0.511);
    expect(data(r.kv, "valve.C") / data(r.kv, "valve.C.min")).toBeCloseTo(1.5, 2);
    // spotřeba dvojzdvihu: (S1+S2)·s·(p+pa)/p0 + mrtvé objemy; ⌀32/12 (300 N ze 434 N): 299 cm³·7,01 = 2,10 l, mrtvý objem přidá pár procent
    const geo = ((Math.PI / 4) * (0.032 ** 2 * 2 - 0.012 ** 2) * 0.2 * 7.01325e5) / 1e5;
    expect(data(r.kv, "air") / 1000 / geo).toBeGreaterThan(0.98);
    expect(data(r.kv, "air") / 1000 / geo).toBeLessThan(1.15);
    expect(data(r.kv, "air.flow")).toBeCloseTo(20 * data(r.kv, "air"), 0);
  });
});

describe("potřebná délka tlumení", () => {
  it("vzorec: 2 J, píst 16,49 cm², z 5 bar abs. na 11 bar abs., tlačná síla 600 N → 7,6 mm", () => {
    // ručně: ε = (5/11)^(1/1,4) = 0,5694; W/l = 5e5·1,649e−3/0,4·((11/5)^(0,4/1,4) − 1) = 520,8 N; 520,8 − 600·0,4306 = 262,4 N; 2/262,4 = 7,62 mm
    expect(1000 * cushionLength(2, 600, 1.649e-3, 5e5, 11e5)).toBeCloseTo(7.62, 1);
  });
  it("válec s navrženou délkou tlumení podle výpočtu v čase opravdu dojede měkce a tlak nepřekročí 10 bar o víc než pětinu", () => {
    for (const t of ["síla 500 N zdvih 200 čas 0.5 s hmotnost 10 hadice 6 délka 2", "síla 300 N zdvih 200 čas 0.5 s hmotnost 3", "síla 0 N zdvih 300 čas 0.6 s hmotnost 8 průměr 40"]) {
      const d = out(`pneumatika návrh ${t} tlak 6`).plan!.r;
      expect(d.cushion, t).toBeLessThan(0.0401);
      const r = solveCyl({ c: d.spec!, s: { p: 6e5 }, soft: d.cushion });
      for (const [i, q] of r.runs.entries()) {
        expect(q.impact!, `${t} ${q.way} ${d.cushion}`).toBeLessThan(0.4 * d.run!.runs[i].impact!);
        expect(q.peak, `${t} ${q.way}`).toBeLessThan(12e5);
      }
    }
  });
});

describe("příkaz pneumatika", () => {
  it("závěr: vyhovuje, na hraně nejistoty, nevyhovuje, stojí a proč, mimo ověřený rozsah", () => {
    const base = "pneumatika válec 50/20 zdvih 200 tlak 6 rozvodič C 5 hmotnost 5 škrcení 1 tlumení 20";
    expect(out(`${base} dovoleno 2 s`).lines[0]).toMatch(/^VYHOVUJE: vysunutí trvá .* z dovolených 2 s/);
    const t = data(out(base).kv, "out.time");
    expect(out(`${base} vysunout dovoleno ${(t * 1.02).toFixed(4)} s`).lines[0]).toMatch(/nejistota sahá/);
    expect(out(`${base} dovoleno 0.1 s`).lines[0]).toMatch(/^NEVYHOVUJE/);
    expect(out(base).lines[0]).toMatch(/^(NEPOSOUZENO|POZOR)/);
    const stuck = out("pneumatika válec 32/12 zdvih 100 tlak 4 rozvodič C 5 síla 400");
    expect(stuck.lines[0]).toMatch(/^NEVYHOVUJE: vysunutí: válec zůstal stát na 0 mm z 100 mm; síla vzduchu 322 N nestačí na 4\d\d N/);
    const far = out(`pneumatika válec 50/20 zdvih 200 tlak 14 rozvodič C 5 hmotnost 5 škrcení 1 dovoleno 2 s`);
    expect(far.lines[0]).toMatch(/mimo ověřený rozsah je výsledek jen orientační: tlak nad 10 bar/);
    expect(far.kv).toMatch(/reliable=no/);
  });
  it("tlumení: seřízená jehla zmenší dopad; 5/3 zastaví v poloze; jednočinný válec vrátí pružina; vzdušník bez přívodu klesá", () => {
    const hard = out("pneumatika válec 50/20 zdvih 200 tlak 6 rozvodič C 5 hmotnost 10 škrcení 1.2 vysunout");
    const soft = out("pneumatika válec 50/20 zdvih 200 tlak 6 rozvodič C 5 hmotnost 10 škrcení 1.2 tlumení 20 vysunout");
    expect(data(hard.kv, "out.v.impact")).toBeGreaterThan(3 * data(soft.kv, "out.v.impact"));
    const stop = out("pneumatika válec 50/20 zdvih 200 tlak 6 rozvodič 5/3 zavřený C 5 hmotnost 5 škrcení 0.5 zastavit 100");
    expect(data(stop.kv, "stop")).toBeGreaterThan(95);
    expect(data(stop.kv, "stop")).toBeLessThan(125);
    const single = out("pneumatika válec 25/10 zdvih 50 tlak 6 rozvodič 3/2 C 1 pružina 40 60");
    expect(single.kv).toMatch(/out\.done=yes.*in\.done=yes/);
    expect(data(single.kv, "in.air")).toBe(0);
    // 2 l na 6 bar: po dvojzdvihu chybí vzduch obou komor
    const tank = out("pneumatika válec 50/20 zdvih 200 tlak 6 rozvodič C 5 škrcení 1 vzdušník 2 l");
    expect(tank.cyl!.r.runs[1].tank).toBeLessThan(6.2e5);
  });
  it("kroky: pořadí a součet časů, současný pohyb, prodleva, nedokončený krok, chybný sled", () => {
    const r = out("pneumatika kroky A+ B+ prodleva 0.2 s B- A- tlak 6 rozvodič C 5 škrcení 1 válec A 50/20 zdvih 200 válec B 32/12 zdvih 100").steps!.r;
    expect(r.done).toBe(true);
    expect(r.rows[2].from - r.rows[1].to!).toBeCloseTo(0.2, 6);
    expect(r.rows[1].from).toBe(r.rows[0].to);
    // první krok = samotný válec A
    const alone = data(out("pneumatika válec 50/20 zdvih 200 tlak 6 rozvodič C 5 škrcení 1 vysunout").kv, "out.time");
    expect(Math.abs(r.rows[0].to! / alone - 1)).toBeLessThan(2e-3);
    expect(out("pneumatika kroky A+&B+ A-&B- tlak 6 rozvodič C 5 válec A 50/20 zdvih 200 válec B 32/12 zdvih 100").steps!.r.rows).toHaveLength(2);
    expect(out("pneumatika kroky A+ B+ tlak 4 rozvodič C 5 válec A 50/20 zdvih 200 válec B 32/12 zdvih 100 síla 900").lines[0]).toMatch(/^NEVYHOVUJE: krok 2 \(B\+\) se nedokončí: válec B stojí na 0 mm/);
    expect(() => out("pneumatika kroky A+ A+ tlak 4 rozvodič C 5 válec A 50/20 zdvih 200")).toThrow(/už v té poloze je/);
  });
  it("nádoba: čas, rozptyl a meze; nemožný cíl odmítne", () => {
    const r = out("pneumatika nádoba 10 l plnění tlak 6 do 5 C 1 b 0.3 izotermicky dovoleno 10 s");
    // τ = V/(C·ρ₀RT₀) = 9,996 s; t = τ·(b − r0 + (1−b)·asin((r−b)/(1−b))) = 8,00 s
    expect(data(r.kv, "time")).toBeCloseTo(8, 1);
    expect(r.lines[0]).toMatch(/^VYHOVUJE/);
    expect(() => out("pneumatika nádoba 10 l plnění tlak 6 do 7 C 1")).toThrow(/nemůže z 0 bar dojít na 7 bar/);
    expect(out("pneumatika nádoba 10 l vyprázdnění tlak 6 tryska 2").lines.join()).toMatch(/95 %.*součinitel trysky nezadaný/);
  });
  it("odolnost: stovka náhodných válců vždy skončí, drží bilanci hmoty a nikdy neprojede doraz", () => {
    let seed = 7;
    const rnd = (a: number, b: number) => a * (b / a) ** ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 100; k++) {
      const D = rnd(8, 200);
      const t = `pneumatika válec ${D.toFixed(1)}/${(D * 0.35).toFixed(1)} zdvih ${rnd(10, 1000).toFixed(1)} tlak ${rnd(1.5, 10).toFixed(2)} rozvodič C ${rnd(0.05, 80).toFixed(3)} b ${rnd(0.05, 0.5).toFixed(2)} hmotnost ${rnd(0.01, 300).toFixed(2)} sklon ${k % 3 ? 0 : 90} ${k % 2 ? `hadice ${rnd(2, 12).toFixed(1)} délka ${rnd(0.2, 10).toFixed(1)}` : ""} ${k % 4 ? `škrcení ${rnd(0.02, 10).toFixed(3)}` : ""} ${k % 5 ? "" : "vzdušník 10 l přívod C 3"} ${k % 2 ? "vysunout" : "zasunout"}`;
      const c = parsePneuLine(t)!;
      if (c.k !== "cylinder") throw new Error("?");
      const r = runPneu(c).cyl!.r;
      for (const q of r.runs) {
        expect(q.leak, t).toBeLessThan(1e-9);
        for (const s of q.samples) if (!(s.x > -1e-6 && s.x < c.job.c.stroke + 1e-6 && s.pa > 0 && s.pb > 0)) throw new Error(`${t}: ${JSON.stringify(s)}`);
      }
    }
  }, 120_000);
});

describe("v protokolu", { timeout: 120_000 }, () => {
  beforeAll(async () => void (await realKernel()), 60_000);
  it("závěr, kód pneu.fail, řádek pro stroj a graf jako soubor", async () => {
    const r = await runReal("pneumatika válec 50/20 zdvih 200 tlak 6 rozvodič C 5 škrcení 1 tlumení 20 dovoleno 2 s graf\npneumatika válec 32/12 zdvih 100 tlak 4 rozvodič C 5 síla 400\npneumatika kroky A+ A- tlak 6 rozvodič C 5 válec A 50/20 zdvih 200 graf", {}, new MemoryWorkspace());
    const t = r.entries.map((e) => `${e.level === "error" ? "✗ " : ""}${e.code ?? ""} ${e.text}\n${e.detail ?? ""}`).join("\n");
    expect(t).not.toMatch(/✗/);
    expect(t).toMatch(/verdict=ok/);
    expect(t).toMatch(/pneu\.fail pneumatika nevyhovuje/);
    expect(t.match(/Graf pneumatiky: .*\.svg/g)).toHaveLength(2);
  });
});
