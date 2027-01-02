/** LT28-07 – zápis, popis a vážení draku bez jádra: profil proti zveřejněným pořadnicím, chybná zadání, text tam a zpět. */
import { describe, expect, it } from "vitest";
import type { Leaf } from "../asm-flatten";
import type { BuildResult } from "../types";
import { checkCraft } from "./check";
import { planform } from "./craft";
import { foilFromPoints, naca4, at, pointsOf } from "./foil";
import { craftText, previewSvg } from "./form";
import { craftOfDoc, parseAirframeLine, parseCraft } from "./parse";
import { buildCraft, hingeOf } from "./solids";
import { weigh } from "./weigh";

describe("drak: zadání", () => {
  it("profil odpovídá zveřejněným pořadnicím (Abbott, von Doenhoff: Theory of Wing Sections, příloha III)", () => {
    // 0012: pořadnice v % tětivy na stanicích 1,25 / 5 / 10 / 30 / 60 / 90
    const f = naca4("0012");
    for (const [x, y] of [[1.25, 1.894], [5, 3.555], [10, 4.683], [30, 6.002], [60, 4.563], [90, 1.448]]) expect(at(f.up, x / 100) * 100).toBeCloseTo(y, 1);
    // 2412: horní a dolní strana na stanicích 10 / 30 / 50 / 80
    const g = naca4("2412");
    for (const [x, u, l] of [[10, 5.63, -3.75], [30, 7.88, -4.12], [50, 7.24, -3.34], [80, 3.75, -1.5]]) {
      expect(at(g.up, x / 100) * 100).toBeCloseTo(u, 0);
      expect(at(g.lo, x / 100) * 100).toBeCloseTo(l, 0);
    }
  });
  it("body v mm i v jiném směru dají týž profil, příliš málo bodů nebo zpřeházené se odmítnou", () => {
    const pts: [number, number][] = [[1, 0], [0.8, 0.03], [0.5, 0.06], [0.2, 0.07], [0, 0], [0.2, -0.03], [0.5, -0.03], [0.8, -0.01], [1, 0]];
    const a = foilFromPoints("A", pts);
    const b = foilFromPoints("A", [...pts].reverse().map(([x, z]) => [x * 250, z * 250]));
    expect(at(a.up, 0.5)).toBeCloseTo(0.06, 2);
    expect(at(b.lo, 0.5)).toBeCloseTo(-0.03, 2);
    // pár bodů 2412 dá hladký profil blízký přesnému, zadané body zůstanou v textu
    const g = naca4("2412");
    const few = [1, 0.7, 0.4, 0.2, 0.08, 0.02].map((x): [number, number] => [x, at(g.up, x)]);
    const s = foilFromPoints("S", [...few, [0, 0], ...[0.02, 0.08, 0.2, 0.4, 0.7, 1].map((x): [number, number] => [x, at(g.lo, x)])]);
    for (const x of [0.005, 0.05, 0.12, 0.3, 0.55, 0.85]) expect(Math.abs(at(s.up, x) - at(g.up, x)), String(x)).toBeLessThan(0.003);
    expect(pointsOf(s)).toHaveLength(13);
    expect(() => foilFromPoints("A", pts.slice(0, 6))).toThrow(/aspoň 9 bodů/);
    expect(() => foilFromPoints("A", [pts[0], pts[2], pts[1], ...pts.slice(3)])).toThrow(/vracejí/);
  });
  it("ukázka jde česky, anglicky i německy a text z okna vrátí totéž", () => {
    const a = parseAirframeLine("drak")!;
    expect(a).toMatchObject({ op: "build", clash: true });
    const c = a.op === "build" ? a.craft : null!;
    checkCraft(c);
    expect(planform(c, c.surfs[0]).span).toBe(57_000);
    expect(() => checkCraft(parseCraft("ukázka; výškovka \"Výškové kormidlo\" od 12"))).toThrow(/trup sahá u kořene|začíná uvnitř trupu/);
    const back = parseCraft(craftText(c));
    expect({ ...back, foils: 0, text: "", name: "" }).toEqual({ ...c, foils: 0, text: "", name: "" });
    for (const t of ["airframe sample; flap \"Klapka vnější\" deflection 20; mass \"Náklad\" 15 t", "flugwerk; klappe \"Klapka vnější\" ausschlag 20; masse \"Náklad\" 15 t"]) {
      const x = parseAirframeLine(t)!;
      if (x.op !== "build") throw new Error("?");
      expect(x.craft.ctrls.find((k) => k.id === "Klapka vnější")!.defl).toBe(20);
      expect(x.craft.masses.find((k) => k.id === "Náklad")!.kg).toBe(15_000);
      expect(x.craft.surfs.length).toBe(3);
    }
    expect(parseAirframeLine("drak hmotnost")).toEqual({ op: "weigh", clash: true });
    expect(parseAirframeLine("drak hmotnost; bez kolizí")).toEqual({ op: "weigh", clash: false });
    expect(parseAirframeLine("drát 5")).toBeNull();
    expect(previewSvg(c)).toMatch(/^<svg/);
  });
  it("plocha, střední tětiva a štíhlost lichoběžníku z učebnicových vzorců", () => {
    const c = parseCraft("křídlo v 0 0 0 hloubka 2000 profil 0012; úsek 5000 hloubka 1000");
    const p = planform(c, c.surfs[0]);
    expect(p.area / 1e6).toBeCloseTo(15, 9);
    expect(p.mac).toBeCloseTo((2 / 3) * 2000 * ((1 + 0.5 + 0.25) / 1.5), 0);
    expect(p.ar).toBeCloseTo(100 / 15, 9);
  });
  it("chybné zadání řekne kde a co opravit", () => {
    const bad: [string, RegExp][] = [
      ["trup délka 10 m", /průměr/],
      ["trup délka 10 m průměr 1 m příď 6 m záď 6 m", /delší než trup/],
      ["křídlo v 0 -5 0 hloubka 300; úsek 900", /pravá strana/],
      ["křídlo v 0 0 0 hloubka 300 profil 24; úsek 900", /není zadaný|čtyři číslice/],
      ["křídlo v 0 0 0 hloubka 300; úsek 900; klapka \"K\" od 10 do 60 výchylka 80", /mimo/],
      ["křídlo v 0 0 0 hloubka 3 kg", /jednotka „kg“/],
      ["úsek 900", /úsek patří/],
      ["vrtule 5", /čekám jedno ze slov/],
      ["křídlo v 0 0 0 hloubka 300", /nemá žádný úsek/],
      ["křídlo v 0 0 0 hloubka 300; úsek 900; směrovka \"S\" od 10 do 60", /chybí svislá/],
      ["křídlo v 0 0 0 hloubka 300; úsek 500; úsek 500 šíp 30; klapka \"K\" od 30 do 70", /zlom/],
      ["křídlo v 0 0 0 hloubka 300; úsek 900; klapka \"K\" od 10 do 50; klapka \"L\" od 45 do 70", /překrývají/],
      ["trup délka 10 m průměr 2 m; křídlo v 3 m 0 0 hloubka 2 m; úsek 6 m; klapka \"K\" od 5 do 50", /začíná uvnitř trupu/],
    ];
    for (const [t, re] of bad) expect(() => checkCraft(parseCraft(t)), t).toThrow(re);
  });
});

describe("drak: sestava a vážení", () => {
  it("díly obou stran, osy kormidel a smysl výchylek", () => {
    const c = parseCraft('ukázka; klapka "Klapka vnější" výchylka 30');
    const d = buildCraft(c);
    expect(d.components!.length).toBe(44);
    expect(d.generator).toMatchObject({ kind: "airframe" });
    const flap = d.components!.filter((x) => /Klapka vnější/.test(x.name));
    expect(flap.length).toBe(2);
    for (const f of flap) expect(f.source.kind === "part" && f.source.doc.features.some((x) => x.type === "datumAxis")).toBe(true);
    const h = hingeOf(c, c.ctrls.find((x) => x.id === "Klapka vnější")!);
    expect(Math.hypot(...h.dir)).toBeCloseTo(1, 9);
  });
  it("dvě krychle a hmota: těžiště a tenzor z ručního výpočtu, otočení otočí i osy", () => {
    // kvádr 100×200×300 mm, 2 kg (hustota 1/3 g/cm³), otočený o 90° kolem z; podruhé posunutý o 1 m v y; bod 4 kg v (1, 0, 0)
    const box: BuildResult = { status: [], metrics: { volume: 6e6, valid: true, inertia: { com: [0, 0, 0], I: [(200 ** 2 + 300 ** 2) / 12, 0, 0, 0, (100 ** 2 + 300 ** 2) / 12, 0, 0, 0, (100 ** 2 + 200 ** 2) / 12] } } } as unknown as BuildResult;
    const doc = { version: 1, kind: "part", name: "k", density: 1 / 3, features: [] };
    const rot = (y: number) => [0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 0, y, 0, 1];
    const leaf = (m: number[], mass?: number) => ({ key: "a", matrix: m, comp: { id: "x", name: "x", group: mass ? "hmoty" : "tělesa", massEach: mass, source: { kind: "part", doc } } }) as unknown as Leaf;
    const w = weigh([leaf(rot(0)), leaf(rot(1000)), leaf([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1000, 0, 0, 1], 4)], () => box);
    expect(w.total).toBeCloseTo(8, 9);
    expect([w.model, w.given]).toEqual([4, 4]);
    expect(w.cog.map((v) => Math.round(v))).toEqual([500, 250, 0]);
    // otočený kvádr: Ixx = m(0,1² + 0,3²)/12, Iyy = m(0,2² + 0,3²)/12; Steiner k (0,5; 0,25; 0)
    const [a, b, z] = [(2 * (0.01 + 0.09)) / 12, (2 * (0.04 + 0.09)) / 12, (2 * 0.05) / 12];
    const own = [(4 * (0.04 + 0.09)) / 12, (4 * (0.01 + 0.09)) / 12, (4 * 0.05) / 12];
    expect(w.I[0]).toBeCloseTo(2 * a + own[0] + 2 * 0.25 ** 2 + 2 * 0.75 ** 2 + 4 * 0.25 ** 2, 9);
    expect(w.I[1]).toBeCloseTo(2 * b + own[1] + 2 * 0.25 + 2 * 0.25 + 4 * 0.25, 9);
    expect(w.I[2]).toBeCloseTo(2 * z + own[2] + 2 * (0.25 + 0.0625) + 2 * (0.25 + 0.5625) + 4 * (0.25 + 0.0625), 9);
    expect(w.I[3]).toBeCloseTo(2 * -0.5 * -0.25 + 2 * -0.5 * 0.75 + 4 * 0.5 * -0.25, 9);
  });
});

it("zadání otevřeného draku má název sestavy, ne obecné „Drak letadla“ (i po přejmenování)", () => {
  const d = { name: "Dopravní letoun 2", generator: { params: { text: parseCraft('"Starý název"; ukázka').text } } };
  const c = craftOfDoc(d);
  expect(c.name).toBe("Dopravní letoun 2");
  expect(c.surfs).toHaveLength(parseCraft("ukázka").surfs.length);
  expect(craftText(c)).toMatch(/^"Dopravní letoun 2"/);
});
