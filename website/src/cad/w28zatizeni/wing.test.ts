/**
 * LT28-13 – zatížení křídla: obálka proti ručnímu výpočtu, poryv proti vlastní integraci pohybu, součet sil, ohyb a krut proti
 * jinému integrálu, průhyb proti učebnicovému nosníku. Hmoty jsou změřené z modelu `drak ukázka; nosníky` (sample-weight.json).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { parseCraft } from "../w28drak/parse";
import { spanOf, type Craft, type V3 } from "../w28drak/craft";
import { airForces, axisOf, inertia, resultants, wingOf, type Force } from "./beam";
import { alleviation, envelope, G, gearForce, gustSpeed, manoeuvre, touchdown } from "./envelope";
import { parseLoadLine } from "./parse";
import { sparCut } from "./spar";
import weight from "./sample-weight.json";
import { caseRows, loadCsv, loadJudge, loadKv, loadLines, loadSvg } from "./text";
import { bentShape, lifeOf, sectionsOf, TWIST, TWIST_FLIGHTS, wingLoads, wingMasses, type Weighed, type WingLoads } from "./wing";

const W = weight as unknown as Weighed;
const near = (a: number, b: number, tol: number) => expect(Math.abs(a / b - 1), `${a} × ${b}`).toBeLessThan(tol);

describe("obálka násobků", () => {
  it("násobky, poryvy a přistání podle vzorců předpisu", () => {
    expect(manoeuvre("25", 200_000)).toEqual([2.5, -1]);
    // 1000 kg = 2204,6 lb: 2,1 + 24000/12204,6 = 4,066 → strop 3,8
    expect(manoeuvre("23", 1000)[0]).toBe(3.8);
    near(manoeuvre("23", 8000)[0], 2.1 + 24_000 / (8000 / 0.45359237 + 10_000), 1e-9);
    near(manoeuvre("23", 1000)[1], -1.52, 1e-9);
    near(gustSpeed("23", 3000, 1.5), 50 * 0.3048, 1e-9);
    near(gustSpeed("23", 35_000 * 0.3048, 1.5), 37.5 * 0.3048, 1e-9);
    // 25.341(a): H = 350 ft u velké tětivy → plná hodnota 56 ft/s u země a 44 ft/s v 15 000 ft
    near(gustSpeed("25", 0, 20), 56 * 0.3048, 1e-9);
    near(gustSpeed("25", 4572, 20), 44 * 0.3048, 1e-9);
    near(touchdown("25", 1e5, 300, false).v, 3.048, 1e-9);
    expect(touchdown("23", 600, 20, false).v).toBeCloseTo(7 * 0.3048, 6);
    // energie: ½·m·v² = η·F·s při plném vztlaku
    near(gearForce(1000, 3, 0.25, 0.8, 1), 4500 / 0.2, 1e-9);
  });

  it("zmírnění poryvu souhlasí s integrací svislého pohybu s neustáleným vztlakem (Küssner, Wagner)", () => {
    for (const [m, S, c, a] of [[1100, 16, 1.5, 4.8], [60_000, 120, 3.9, 5.2], [200_000, 360, 7.4, 5.3]]) {
      const [Kg, mu] = alleviation({ m, S, c, a, h: 0 });
      // s = dráha v půltětivách; poryv 1 − cos délky 25 tětiv; n = a·ρ·V·S/2·(u − w)/W s náběhy vztlaku
      const ds = 0.01;
      const gust = (s: number) => (s < 50 ? 0.5 * (1 - Math.cos((2 * Math.PI * s) / 50)) : 0);
      // paměťové členy: Küssner 1 − 0,5e^(−0,13s) − 0,5e^(−s), Wagner 1 − 0,165e^(−0,0455s) − 0,335e^(−0,3s)
      let [w, k1, k2, p1, p2, top, uOld, wOld] = [0, 0, 0, 0, 0, 0, 0, 0];
      for (let s = ds; s < 60; s += ds) {
        const u = gust(s);
        const [du, dw] = [u - uOld, w - wOld];
        [uOld, wOld] = [u, w];
        k1 = k1 * Math.exp(-0.13 * ds) + du;
        k2 = k2 * Math.exp(-ds) + du;
        p1 = p1 * Math.exp(-0.0455 * ds) + dw;
        p2 = p2 * Math.exp(-0.3 * ds) + dw;
        const lift = u - 0.5 * k1 - 0.5 * k2 - (w - 0.165 * p1 - 0.335 * p2);
        top = Math.max(top, lift);
        // dw/ds = (c/2V)·(ρVSa/2m)·lift = lift/(2μ)
        w += (lift / (2 * mu)) * ds;
      }
      near(top, Kg, 0.05);
    }
  });

  it("omezení vztlakem a návrhová obratová rychlost", () => {
    const e = envelope({ rule: "25", m: 200_000, S: 360, c: 7.4, a: 5.3, h: 0, clMax: 1.4, clMin: -1, VC: 160, VD: 200 });
    near(e.VS, Math.sqrt((2 * 200_000 * G) / (1.225 * 360 * 1.4)), 1e-9);
    near(e.VA, e.VS * Math.sqrt(2.5), 1e-9);
    const g = e.points.find((p) => p.id === "GC+")!;
    near(g.n - 1, (e.Kg * 1.225 * g.U! * 160 * 5.3 * 360) / (2 * 200_000 * G), 1e-9);
  });
});

describe("křídlo jako nosník", { timeout: 300_000 }, () => {
  let c: Craft;
  let r: WingLoads;
  beforeAll(async () => {
    c = parseCraft("ukázka; nosníky");
    r = await wingLoads(c, W, parseLoadLine('zatížení VC 160 m/s VD 200 m/s materiál "EN AW-7075-T6" lety 40000')!.set);
  }, 300_000);

  it("vzdušné síly nesou násobek tíhy a bez klopení", () => {
    for (const q of r.cases) expect(Math.abs(q.sum)).toBeLessThan(1e-6);
    expect(r.cases.map((q) => q.c.id)).toEqual(expect.arrayContaining(["A", "C", "D", "F", "GC+", "GC-", "C0", "L", "LT"]));
    expect(r.rule).toBe("25");
  });

  it("síla a ohyb u trupu: přímý součet sil a dvojí integrál rozloženého zatížení dají totéž", () => {
    const q = r.cases.find((x) => x.c.id === "C")!;
    const f = wingOf(c)!;
    const list: Force[] = [...airForces(q.air.strips), ...inertia(c, f, wingMasses(c, f, W), q.c.n)];
    const a = r.axis[0];
    // rovnováha: síly vně řezu po jednom, pás rozdělený na deset dílků
    let [V, Mx, My] = [0, 0, 0];
    for (const s of list) for (let i = 0; i < 400; i++) {
      const o = (s.half ?? 0) * ((i + 0.5) / 200 - 1);
      const y = s.at[1] + o;
      if (y <= a.p[1]) continue;
      const dx = s.at[0] + (o * a.e[0]) / a.e[1] - a.p[0];
      const dz = s.at[2] + (o * a.e[2]) / a.e[1] - a.p[2];
      const F = s.f.map((v) => v / 400) as V3;
      V += F[0] * a.u[0] + F[1] * a.u[1] + F[2] * a.u[2];
      Mx += (y - a.p[1]) * F[2] - dz * F[1] + (s.m?.[0] ?? 0) / 400;
      My += dz * F[0] - dx * F[2] + (s.m?.[1] ?? 0) / 400;
    }
    near(q.r[0].V, V, 2e-3);
    // složka kolem osy kolmé k nosníku; svislý člen je malý a v kontrole chybí
    near(q.r[0].M, Mx * a.h[0] + My * a.h[1], 5e-3);
    // ohyb jako integrál posouvající síly po délce osy; zbytek dávají bodové momenty hmot mimo osu
    let I = 0;
    for (let i = 1; i < r.axis.length; i++) I += ((q.r[i].V + q.r[i - 1].V) / 2) * Math.hypot(...r.axis[i].p.map((v, k) => v - r.axis[i - 1].p[k]));
    near(q.r[0].M, I, 0.06);
  });

  it("rovnoměrné zatížení rovného křídla: V = qL, M = qL²/2, průhyb a krut konce podle učebnice", () => {
    const k = parseCraft('"T"; křídlo v 0 0 0 hloubka 1000 profil 0012 stěna 3; úsek 6000 hloubka 1000 šíp 0 vzepětí 0 profil 0012; nosníky 20 60 stojina 4 pásnice 50 8 žebra 500 2', true);
    const f = wingOf(k)!;
    const ax = axisOf(k, f);
    const q = 2000;
    const list: Force[] = Array.from({ length: 60 }, (_, i) => ({ at: [0.4, 0.05 + 0.1 * i, 0], f: [0, 0, q * 0.1], half: 0.05 }));
    const R = resultants(ax, list);
    near(R[0].V, q * 6, 1e-9);
    near(R[0].M, (q * 36) / 2, 1e-6);
    expect(Math.abs(R[0].T)).toBeLessThan(1e-3 * R[0].M);
    const { secs, props } = sectionsOf(f, ax);
    const b = bentShape(ax, props, secs, R, r.mech);
    // q L⁴/8EI
    near(b.w[b.w.length - 1], ((q / 1000) * 6000 ** 4) / (8 * r.mech.E * props[0].Ixx), 0.01);
    expect(spanOf(f)).toBe(6000);
  });

  it("závěr, tabulka i obrázek; bez mezí materiálu a bez nosníků je výsledek orientační", async () => {
    expect(loadJudge(r)).toMatchObject({ state: "ok" });
    expect(r.worst.rf).toBeGreaterThan(1);
    expect(caseRows(r)).toHaveLength(r.cases.length);
    expect(loadLines({ r }).join("\n")).toMatch(/velikosti stupňů kromě největšího ověřené nejsou/);
    expect(loadCsv(r).split("\n").length).toBe(r.cases.length * r.axis.length + 3);
    expect(loadSvg(r)).not.toMatch(/NaN|Infinity|<style/);
    const plain = parseCraft("ukázka");
    plain.surfs.forEach((f) => delete f.box);
    const bare = await wingLoads(plain, W, parseLoadLine("zatížení VC 160 m/s VD 200 m/s")!.set);
    expect(loadJudge(bare)).toMatchObject({ state: expect.stringMatching(/warn|bad/) });
    expect(bare.why.join(" ")).toMatch(/nemá zadané nosníky/);
    expect(() => sparCut(bare)).toThrow(/nosníky/);
  });

  it("příliš rychlý let je mimo ověřený rozsah a slabé pásnice neunesou", async () => {
    const fast = await wingLoads(c, W, parseLoadLine('zatížení VC 180 m/s VD 290 m/s materiál "EN AW-7075-T6"')!.set);
    expect(fast.why.join(" ")).toMatch(/Mach/);
    const thin = await wingLoads(parseCraft("ukázka; křídlo v 20 m 1,8 m -1,6 m hloubka 11,2 m profil 2412 nastavení 2 stěna 3; úsek 7,4 m hloubka 7,2 m šíp 34 vzepětí 6 kroucení -1 profil 2411; úsek 19,3 m hloubka 2,3 m šíp 32 vzepětí 6 kroucení -4 profil 2410; nosníky 15 60 stojina 4 pásnice 200 20 konec 60 6 žebra 900 3"), W, parseLoadLine('zatížení VC 160 m/s VD 200 m/s materiál "EN AW-7075-T6"')!.set);
    expect(loadJudge(thin).state).toBe("bad");
  });

  it("kus nosníku: napětí z jeho sil se rovná napětí skříně", () => {
    const s = sparCut(r);
    // krajní vlákno pásnice je těsně pod potahem, který je dál od osy; síla je součet napětí po průřezu pásnice se stojinou
    const k = r.axis.findIndex((a) => a.p[1] === s.y);
    const q = r.cases.find((x) => x.c.id === s.case)!;
    near(s.up ? -s.top : s.bottom, s.up ? -q.s[k].sc : q.s[k].st, 0.1);
    const slope = (s.top - s.bottom) / s.tall;
    const sum = (z0: number, z1: number, b: number) => b * ((z1 - z0) * s.bottom + (slope * (z1 * z1 - z0 * z0)) / 2);
    near(s.N, s.up ? sum(0, s.tall - s.h, s.web) + sum(s.tall - s.h, s.tall, s.w) : sum(0, s.h, s.w) + sum(s.h, s.tall, s.web), 1e-9);
    expect(Math.abs(s.at - (100 * (r.axis[r.worst.at].s - r.axis[0].s)) / (r.axis.at(-1)!.s - r.axis[0].s))).toBeLessThan(6);
    expect(s.line).toMatch(/^pevnost podpora -X síla \+X -?\d+ 0 -?\d+ moment \+X 0 -?[\d.]+ 0 E=70000 nu=0.33 Re=460 Rm=530 síť [\d.]+$/);
  });

  it("únava: poškození jednoho bloku podle Minera, větší napětí a vrub život krátí", () => {
    const a = lifeOf(r.mech, 70, -20, 3, "machined", 18)!;
    const b = lifeOf(r.mech, 90, -20, 3, "machined", 18)!;
    const k = lifeOf(r.mech, 70, -20, 4, "machined", 18)!;
    // veřejná tabulka: cyklů v bloku a letů podle typů
    expect(TWIST.reduce((v, [, n]) => v + n, 0)).toBe(398_665);
    expect([1, 1, 3, 9, 24, 60, 181, 420, 1090, 2211].reduce((v, n) => v + n, 0)).toBe(TWIST_FLIGHTS);
    // počet letů se uživateli neukazuje jako výsledek
    const txt = loadLines({ r }).join("\n");
    expect(txt).toMatch(/Únava NEOVĚŘENO/);
    expect(txt).not.toMatch(/odhad [\d\s\u00a0]+letů/);
    expect(loadKv({ r })).toMatch(/life=unverified/);
    expect(b.flights).toBeLessThan(a.flights);
    expect(k.flights).toBeLessThan(a.flights);
    expect(a.gag).toBeGreaterThan(0.3);
    expect(lifeOf({ ...r.mech, rm: undefined }, 70, -20, 3, "machined", 18)).toBeNull();
  });
});

describe("zápis", () => {
  it("česky, anglicky i německy; chyby řeknou, co opravit", () => {
    expect(parseLoadLine("pevnost podpora F1")).toBeNull();
    const a = parseLoadLine('zatížení předpis 23 VC 60 m/s VD 270 km/h výška 2 km CLmax 1,5 násobek 3,8 -1,5 materiál "EN AW-2024-T3" přistání 1 t klesání 2,5 m/s lety 5000 tabulka díl 30 %')!;
    expect(a).toMatchObject({ table: true, picture: false, part: 30, set: { rule: "23", VC: 60, VD: 75, h: 2000, clMax: 1.5, nPos: 3.8, nNeg: -1.5, material: "EN AW-2024-T3", landing: 1000, sink: 2.5, flights: 5000 } });
    expect(parseLoadLine("airload rule CS-25 altitude 1000 m material S355 picture part")).toMatchObject({ picture: true, part: "worst", set: { rule: "25", h: 1000, material: "S355" } });
    expect(parseLoadLine("lastannahme vorschrift 25 höhe 1 km flüge 20000 Re=460 Rm=530 E=70")).toMatchObject({ set: { h: 1000, flights: 20_000, given: { re: 460, rm: 530, E: 70_000 } } });
    expect(() => parseLoadLine("zatížení VC rychle")).toThrow(/čekám číslo/);
    expect(() => parseLoadLine("zatížení předpis 99")).toThrow(/25 .* nebo 23/);
    expect(() => parseLoadLine("zatížení něco")).toThrow(/nerozumím/);
  });
});
