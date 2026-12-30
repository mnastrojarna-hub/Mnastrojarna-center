import { describe, expect, it } from "vitest";
import { nameFromBrief, readBrief } from "./brief-read";
import { briefPhrases } from "./phrases";
import { partLines } from "./task-spec";

const ok = (t: string) => {
  const r = readBrief(t);
  expect(r.missing, t).toEqual([]);
  return r.part!;
};

describe("zadání větou → díl (AG28-01)", () => {
  it("deska s dírami od okrajů a středovou dírou H7", () => {
    const p = ok("Deska 120 × 80 × 15, 4× díra Ø9 skrz 12 mm od okrajů, středová díra Ø30 H7. Materiál S235, sražení hran 1 mm.");
    expect(p).toMatchObject({ shape: "plate", length: 120, width: 80, thickness: 15, chamfer: 1, material: "S235", tolerances: [{ diameter: 30, fit: "H7" }] });
    expect(p.holes).toEqual([{ diameter: 9, positions: [[12, 12], [108, 12], [12, 68], [108, 68]] }, { diameter: 30, positions: [[60, 40]] }]);
    expect(partLines(p)).toContain("díra 9 skrz v 12 12 v 108 12 v 12 68 v 108 68");
  });
  it("anglická deska se závity: „Four M8 holes“ = 4 kusy, ne 8", () => {
    const p = ok("Plate 200 x 100 x 20 mm, material S355J2. Four M8 holes 15 mm from the edges, through. Break edges 0.5.");
    expect(p.holes).toEqual([{ thread: "M8", positions: [[15, 15], [185, 15], [15, 85], [185, 85]] }]);
    expect(p.chamfer).toBe(0.5);
  });
  it("příruba cs / de", () => {
    expect(ok("Příruba Ø160 × 20, středová díra Ø50 H7 skrz, 6× Ø11 skrz na roztečné kružnici Ø120. Materiál S235JR. Sražení hran 1 × 45°.").holes?.[1]).toEqual({ diameter: 11, pitch_circle: { diameter: 120, count: 6 } });
    expect(ok("Flansch Ø200 x 25, Mittelbohrung Ø80 H7, 8 Bohrungen Ø14 auf Teilkreis Ø160, Werkstoff C45.")).toMatchObject({ shape: "disc", diameter: 200, thickness: 25, material: "C45" });
  });
  it("hřídel se závitem, úseky i slovy", () => {
    expect(ok("Hřídel: Ø30 × 40, Ø40 × 60, Ø24 × 30, celková délka 130. Materiál C45. Sražení čel 1 × 45°. Závit M24 délka 20 na konci.")).toMatchObject({ shape: "shaft", chamfer: 1, threads: [{ designation: "M24", length: 20, end: "right" }] });
    expect(ok("Shaft diameter 25 length 80, then diameter 35 length 50, then diameter 20 length 30. Material 42CrMo4.").segments).toHaveLength(3);
  });
  it("plechový úhelník, trubka, pouzdro", () => {
    expect(ok("Plechový úhelník 60 × 40, šířka 50, tloušťka 2, vnitřní poloměr ohybu 2. Materiál 1.4301. 2× díra Ø6,5 skrz (15; 10), (15; 40).")).toMatchObject({ shape: "sheet_angle", length: 60, height: 40, width: 50, thickness: 2, bend_radius: 2 });
    expect(ok("Trubka Ø50/Ø40 délka 100, ocel S235")).toMatchObject({ shape: "tube", diameter: 50, inner_diameter: 40, length: 100 });
    expect(ok("Pouzdro vnější Ø40, vnitřní Ø25 H7, délka 50, materiál CuSn8")).toMatchObject({ inner_diameter: 25, tolerances: [{ diameter: 25, fit: "H7" }] });
  });
  it("deska s kapsou a roztečí: poloha je přiznaný předpoklad", () => {
    const r = readBrief("Deska 150x100x12, 4x M10 rozteč 120 x 70, materiál S235, uprostřed kapsa 60 x 40 hloubka 5");
    expect(r.missing).toEqual([]);
    expect(r.part?.holes?.[0].positions).toEqual([[15, 15], [135, 15], [15, 85], [135, 85]]);
    expect(r.part?.pockets).toEqual([{ length: 60, width: 40, depth: 5, center: [75, 50] }]);
    expect(r.assumed.join()).toContain("120 × 70");
  });
  it("co nepřečte, to neodhadne", () => {
    for (const t of ["Deska 100 × 60 × 10 s drážkou 8 × 40", "Deska 100 × 60 × 10, díra Ø10", "Deska 100 × 60 × 10, výběh 33 mm", "Držák motoru podle představy", "Hřídel Ø30 × 40, Ø40 × 60, celková délka 130"]) expect(readBrief(t).missing.length, t).toBeGreaterThan(0);
  });
  it("stejně velké úseky hřídele se neslévají (dřív zmizel třetí a balík hlásil HOTOVO)", () => {
    expect(ok("Hřídel Ø20 × 30, Ø30 × 80, Ø20 × 30, materiál 42CrMo4").segments).toEqual([{ diameter: 20, length: 30 }, { diameter: 30, length: 80 }, { diameter: 20, length: 30 }]);
    expect(ok("Osazený hřídel Ø25 × 40, Ø35 × 70, Ø25 × 40, C45").segments).toHaveLength(3);
    expect(ok("Hladký čep průměr 18 h6, délka 90, C45")).toMatchObject({ segments: [{ diameter: 18, length: 90 }], tolerances: [{ diameter: 18, fit: "h6" }] });
  });
  it("běžné obraty tří jazyků", () => {
    expect(ok("Udělej mi desku 140x90 tloušťka 12 z materiálu S355, v rozích 4 díry průměr 11, vzdálenost od hrany 15.").holes?.[0]).toEqual({ diameter: 11, positions: [[15, 15], [125, 15], [15, 75], [125, 75]] });
    expect(ok("Deska 160 × 120 × 20 z oceli S355J2 se čtyřmi děrami Ø13 ve vzdálenosti 20 mm od hran a středovou dírou Ø50 H7.").holes?.map((h) => h.positions?.length)).toEqual([4, 1]);
    expect(ok("Podložka Ø80 tl. 8 s dírou Ø25 uprostřed, S235")).toMatchObject({ shape: "disc", holes: [{ diameter: 25, positions: [[0, 0]] }] });
    expect(ok("Podložka vnější průměr 100, vnitřní průměr 52, tloušťka 10, materiál C45.")).toMatchObject({ diameter: 100, thickness: 10, holes: [{ diameter: 52 }] });
    expect(ok("Make a flange, outer diameter 120 mm, 15 mm thick, bore 40 H7, 4 holes 9 mm on PCD 90, material C45.")).toMatchObject({ diameter: 120, thickness: 15, holes: [{ diameter: 40 }, { diameter: 9, pitch_circle: { diameter: 90, count: 4 } }] });
    expect(ok("Bushing OD 30, ID 20 H7, length 40, C45")).toMatchObject({ shape: "tube", diameter: 30, inner_diameter: 20, length: 40 });
    expect(ok("Halteplatte 100 × 100 × 10, Werkstoff S235, vier Bohrungen Ø8,5 mit 10 mm Randabstand.").holes?.[0].positions).toHaveLength(4);
  });
  it("české „od 30“ není zkratka OD a neznámý materiál se nezamlčí", () => {
    expect(briefPhrases("Deska 80 × 50 × 12,5 mm")).toMatch(/12,5(?![.,])/); // tečka věty nesmí splynout s číslem
    expect(briefPhrases("díry 10 mm od 30 mm hrany")).toBe("díry 10 mm od 30 mm hrany");
    expect(ok("Deska 100 × 60 × 10 z bronzu CuSn8").material).toBe("CuSn8");
    expect(readBrief("Ocelová deska 100 × 60 × 10").assumed.join()).toContain("ocelova");
  });
  it("vnitřní rádius plechového úhelníku je poloměr ohybu", () => {
    expect(ok("Úhelník z plechu tl. 3 mm, ramena 100 a 60, šířka 80, vnitřní rádius 3, S235")).toMatchObject({ shape: "sheet_angle", length: 100, height: 60, width: 80, thickness: 3, bend_radius: 3 });
    expect(ok("Bracket from sheet metal, 70 x 45 legs, 40 wide, 2 mm thick, inside bend radius 2, material 1.4301.")).toMatchObject({ width: 40, bend_radius: 2 });
  });
  it("úseky slovem délka, hliník s číslem, druh bez jakosti, německé počty závitů", () => {
    expect(ok("Hřídel: Ø25 délka 30, Ø35 délka 60, Ø25 délka 30, ocel C45")).toMatchObject({ shape: "shaft", segments: [{ diameter: 25, length: 30 }, { diameter: 35, length: 60 }, { diameter: 25, length: 30 }] });
    expect(ok("Base plate 220 x 140 x 18, aluminium 6061.")).toMatchObject({ material: "EN AW-6061" });
    expect(ok("Distanzring Außendurchmesser 50, Innendurchmesser 30, Dicke 8, Messing.")).toMatchObject({ material: "mosaz" });
    expect(ok("Platte 160 × 90 × 12, vier Gewindebohrungen M6 in den Ecken, Randabstand 10, C45.").holes).toHaveLength(1);
  });
  it("4 holes 9 mm 10 mm from edges", () => {
    expect(ok("Plate 100 x 60 x 10 mm, S235, 4 holes 9 mm 10 mm from edges.").holes).toMatchObject([{ diameter: 9, positions: [[10, 10], [90, 10], [10, 50], [90, 50]] }]);
  });
  it("x= y=, průměr bez Ø u slova díra, úseky slovem diameter, Kanten gefast", () => {
    expect(ok("Rectangular plate 200 x 100 x 10 mm, material S235, 2 holes dia 12 at x=40 y=50 and x=160 y=50.").holes).toMatchObject([{ diameter: 12, positions: [[40, 50], [160, 50]] }]);
    expect(ok("Příruba: vnější průměr 180, tloušťka 18, středová díra 70 H7, 6x díra 14 na roztečné kružnici 140, S235.").holes).toMatchObject([{ diameter: 70 }, { diameter: 14, pitch_circle: { diameter: 140, count: 6 } }]);
    expect(ok("Stepped shaft with three sections: diameter 30 length 40, diameter 45 length 70, diameter 30 length 40.").segments).toHaveLength(3);
    expect(ok("Platte 180 x 120 x 15 mm aus S355, Kanten 1 x 45° gefast.")).toMatchObject({ chamfer: 1 });
  });
  it("název z první věty", () => {
    expect(nameFromBrief("Příruba Ø160 × 20")).toBe("Příruba");
    expect(nameFromBrief("Plate 200 x 100 x 20 mm")).toBe("Plate");
  });
});
