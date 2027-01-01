/**
 * LT28-08 – vírová mříž proti číslům mimo tento kód.
 * Obdélníková křídla a kruh: E. O. Tuck, Some accurate solutions of the lifting surface integral equation, J. Austral. Math.
 * Soc. B 35 (1993), s. 127–144, tab. 1 a rovnice (1.10) (Hauptmann, Miloh 1986).
 * Šípové křídlo Warren 12: W. H. Mason, Applied Computational Aerodynamics, kap. 6, obr. 6-33 (Virginia Tech, 1998).
 */
import fs from "node:fs";
import { afterAll, describe, expect, it } from "vitest";
import { planform } from "./craft";
import { parseCraft } from "./parse";
import { lattice, Vlm, type Flow } from "./vlm";

const note: string[] = [];
afterAll(() => void (process.env.DRAK_ODCHYLKY && fs.appendFileSync(process.env.DRAK_ODCHYLKY, note.join("\n") + "\n")));
const near = (what: string, v: number, want: number, pct: number) => {
  note.push(`${what}: ${v.toFixed(5)} / ${want.toFixed(5)} = ${((v / want - 1) * 100).toFixed(2)} %`);
  expect(Math.abs(v / want - 1) * 100, what).toBeLessThan(pct);
};
const flow = (p: Partial<Flow> = {}): Flow => ({ alpha: 0, beta: 0, p: 0, q: 0, r: 0, defl: {}, ...p });
const make = (t: string, half = 20, nc = 8, mach = 0, ref: [number, number, number] = [0, 0, 0]) => {
  const c = parseCraft(t);
  const p = planform(c, c.surfs[0]);
  return new Vlm(lattice(c, ref, { S: p.area, b: p.span, c: p.mac }, half, nc), mach);
};
const slope = (m: Vlm) => (m.solve(flow({ alpha: 0.5 })).CL - m.solve(flow({ alpha: -0.5 })).CL) / (Math.PI / 180);
const rect = (ar: number) => `křídlo v 0 0 0 hloubka 1000 profil 0010; úsek ${500 * ar}`;
/** eliptické křídlo z úseků: poloměr po rozpětí `k` m, největší tětiva 2 m, střed tětiv na přímce */
const ellipse = (k: number, half: number, nc: number): Vlm => {
  const n = 40;
  const y = Array.from({ length: n + 1 }, (_, i) => Math.sin(((Math.PI / 2) * i) / n));
  const ch = y.map((v) => Math.max(0.004, Math.sqrt(Math.max(0, 1 - v * v))));
  const c = parseCraft("křídlo v 0 0 0 hloubka 2000 profil 0010; úsek 5000");
  c.surfs[0].segs = y.slice(1).map((v, i) => ({ len: (v - y[i]) * 1000 * k, chord: 2000 * ch[i + 1], sweep: (Math.atan((ch[i] - ch[i + 1]) / ((v - y[i]) * k)) * 180) / Math.PI, dihedral: 0, twist: 0, foil: "0010" }));
  const p = planform(c, c.surfs[0]);
  return new Vlm(lattice(c, [0, 0, 0], { S: p.area, b: p.span, c: p.mac }, half, nc), 0);
};

describe("vírová mříž", () => {
  it("obdélníkové křídlo: sklon vztlakové čáry podle přesného řešení (Tuck 1993)", () => {
    for (const [ar, want] of [[1, 1.46023], [2, 2.47446], [4, 3.61205], [8, 4.58606], [15, 5.21907]]) near(`obdélník ${ar}`, slope(make(rect(ar), 20, 8)), want, 2);
  });
  it("kruhové a štíhlé eliptické křídlo: sklon a indukovaný odpor", () => {
    near("kruh", slope(ellipse(1, 40, 8)), 32 / (8 + Math.PI ** 2), 3);
    const m = ellipse(8, 40, 6);
    const r = m.solve(flow({ alpha: 4 }));
    near("elipsa: CDi proti CL²/(π·A)", r.CD, (r.CL * r.CL) / (Math.PI * ((m.L.b * m.L.b) / m.L.S)), 2);
  });
  it("šípové křídlo Warren 12: sklon vztlaku a momentu k vrcholu", () => {
    // rozpětí 2√2, tětivy 1,5 a 0,5, šíp náběžné hrany 53,54°; moment k vrcholu, délka = střední tětiva S/b = 1
    const m = make("křídlo v 0 0 0 hloubka 1500 profil 0010; úsek 1414,2136 hloubka 500 šíp 53,54", 24, 8);
    near("Warren 12 CLα", slope(m), 2.743, 3);
    const cm = ((m.solve(flow({ alpha: 0.5 })).Cm - m.solve(flow({ alpha: -0.5 })).Cm) / (Math.PI / 180)) * m.L.c;
    near("Warren 12 CMα", cm, -3.1, 3);
  });
  it("jemnější síť se blíží jedné hodnotě", () => {
    const v = [[8, 4], [16, 8], [32, 12]].map(([h, n]) => slope(make("křídlo v 0 0 0 hloubka 1500 profil 0010; úsek 5000 hloubka 700 šíp 30", h, n)));
    note.push(`síť 8×4, 16×8, 32×12: ${v.map((x) => x.toFixed(4)).join(", ")}`);
    expect(Math.abs(v[2] - v[1])).toBeLessThan(Math.abs(v[1] - v[0]));
    expect(Math.abs(v[2] / v[1] - 1)).toBeLessThan(0.01);
  });
  it("souměrnost a smysl: bez vybočení žádná boční síla, křidélka točí vpravo, klapka zvedá", () => {
    const m = make("křídlo v 0 0 0 hloubka 1500 profil 2412; úsek 5000 hloubka 900 šíp 20 vzepětí 5; klapka \"K\" od 5 do 50; křidélko \"KR\" od 60 do 95", 20, 8, 0, [500, 0, 0]);
    const r = m.solve(flow({ alpha: 3, defl: { K: 10 } }));
    for (const k of ["CY", "Cl", "Cn"] as const) expect(Math.abs(r[k])).toBeLessThan(1e-9);
    expect(m.solve(flow({ alpha: 3, defl: { K: 10 } })).CL).toBeGreaterThan(m.solve(flow({ alpha: 3 })).CL);
    expect(m.solve(flow({ alpha: 3, defl: { KR: 5 } })).Cl).toBeGreaterThan(0); // pravé křidélko nahoru = pravé křídlo dolů
  });
  it("celý letoun proti jinému programu (AeroSandbox 4.6.2, vírová mříž 8 × 24 na úsek)", () => {
    // totéž uspořádání: křídlo s profilem 2412, obě ocasní plochy, bez trupu a výchylek; vztažný bod x 27,5 m, náběh 2°, M 0
    const c = parseCraft("ukázka; křídlo profil 2412; sop v 47,5 m 0 2,3 m hloubka 7,6 m; úsek 9,6 m hloubka 2,7 m šíp 40");
    for (const g of c.surfs[0].segs) g.foil = "2412";
    c.ctrls = [];
    const m = new Vlm(lattice(c, [27500, 0, -700], { S: 359.83e6, b: 57000, c: 7425.9 }, 24, 8), 0);
    const at = (p: Partial<Flow>) => m.solve(flow({ alpha: 2, ...p }));
    const R = Math.PI / 180;
    const d = (k: keyof Flow, h: number, by: number, n: "CL" | "CY" | "Cl" | "Cm" | "Cn") => ((at({ [k]: (k === "alpha" ? 2 : 0) + h })[n] as number) - (at({ [k]: (k === "alpha" ? 2 : 0) - h })[n] as number)) / (2 * by);
    near("letoun CL", at({}).CL, 0.3923, 5);
    near("letoun CLα", d("alpha", 0.5, 0.5 * R, "CL"), 5.1966, 5);
    near("letoun Cmα", d("alpha", 0.5, 0.5 * R, "Cm"), -2.5386, 5);
    near("letoun CYβ", d("beta", 0.5, 0.5 * R, "CY"), -0.3293, 5);
    near("letoun Clβ", d("beta", 0.5, 0.5 * R, "Cl"), -0.1848, 5);
    near("letoun Cnβ", d("beta", 0.5, 0.5 * R, "Cn"), 0.1231, 5);
    near("letoun Clp", d("p", 0.01, 0.01, "Cl"), -0.4458, 5);
    near("letoun Cnp", d("p", 0.01, 0.01, "Cn"), -0.0286, 5);
    near("letoun CLq", d("q", 0.01, 0.01, "CL"), 12.138, 5);
    near("letoun Cmq", d("q", 0.01, 0.01, "Cm"), -26.8903, 5);
    near("letoun Clr", d("r", 0.01, 0.01, "Cl"), 0.1287, 5);
    near("letoun Cnr", d("r", 0.01, 0.01, "Cn"), -0.1354, 5);
  });
});
