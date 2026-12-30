import { describe, expect, it } from "vitest";
import { briefFacts } from "../w25a21/brief-facts";
import { readBrief } from "./brief-read";
import { geomPhrases } from "./geom-phrases";
import { partLines, sheetLines } from "./task-spec";

const seg = (b: string) => readBrief(b).part?.segments?.map((s) => [s.diameter, s.length]);
const pos = (b: string) => readBrief(b).part?.holes?.map((h) => [h.leg, h.positions]);
const ANGLE = "Plechový úhelník 80 × 50, šířka 60, tloušťka 3, vnitřní poloměr ohybu 3, S235.";

describe("osazení slovem", () => {
  it("oba konce, každý konec jinak, výslovná celková délka; výklad délky se přizná", () => {
    const r = readBrief("Hřídel průměr 40 délka 200, na obou koncích osazení Ø30 délka 40, materiál C45.");
    expect(r.missing).toEqual([]);
    expect(r.part!.segments).toEqual([{ diameter: 30, length: 40 }, { diameter: 40, length: 120 }, { diameter: 30, length: 40 }]);
    expect(r.assumed.join()).toContain("200");
    expect(seg("Hřídel Ø50 × 300, na levém konci osazení Ø40 h6 × 60 a na pravém konci osazení Ø35 × 50. Ocel C45.")).toEqual([[40, 60], [50, 190], [35, 50]]);
    expect(readBrief("Hřídel Ø50 × 300, na levém konci osazení Ø40 h6 × 60 a na pravém konci osazení Ø35 × 50. Ocel C45.").part!.tolerances).toEqual([{ diameter: 40, fit: "h6" }]);
    expect(seg("Shaft diameter 50, overall length 260, Ø35 × 45 steps on both ends, C45.")).toEqual([[35, 45], [50, 170], [35, 45]]);
    expect(seg("Welle Ø40 × 200, an beiden Enden abgesetzt auf Ø30, Länge 40, Werkstoff C45.")).toEqual([[30, 40], [40, 120], [30, 40]]);
  });
  it("kontrola proti zadání čte tytéž úseky", () => {
    const t = briefFacts(["Hřídel Ø40 × 200, na obou koncích osazení Ø30 délka 40."]).tuples.map((x) => x.vals.map((v) => v.v));
    expect(t).toContainEqual([40, 120]);
    expect(t).not.toContainEqual([40, 200]);
  });
  it("nákružek uprostřed; osazení bez místa se nestaví na konec", () => {
    expect(seg("Hřídel Ø40 × 160, uprostřed osazení Ø50 × 20, C45.")).toEqual([[40, 70], [50, 20], [40, 70]]);
    for (const b of ["Hřídel Ø40 × 160, osazení Ø50 × 20, C45.", "Hřídel Ø40 × 160, uprostřed osazení Ø30 × 20, C45."]) expect(readBrief(b).missing, b).not.toEqual([]);
  });
  it("další běžné zápisy", () => {
    expect(seg("Čep Ø25 × 90, jeden konec osazený na Ø18 v délce 20, ocel C45.")).toEqual([[25, 70], [18, 20]]);
    expect(seg("Welle Ø40 × 200, an jedem Ende abgesetzt auf Ø30, Länge 40, C45.")).toEqual([[30, 40], [40, 120], [30, 40]]);
    expect(seg("Welle Ø55, Gesamtlänge 300, linkes Ende Ø45 × 60, rechtes Ende Ø40 × 50, Werkstoff C45.")).toEqual([[45, 60], [55, 190], [40, 50]]);
    expect(seg("Osazený hřídel, celková délka 240, největší průměr 48, na obou koncích Ø38 v délce 35. Materiál C45.")).toEqual([[38, 35], [48, 170], [38, 35]]);
    expect(seg("Make a shaft 40 mm diameter, 250 mm long, with a Ø30 × 35 step on each end. Material C45.")).toEqual([[30, 35], [40, 180], [30, 35]]);
    expect(seg("Hřídel Ø45 délky 220 mm, na obou koncích osazený na Ø35 v délce 30 mm, ocel C45.")).toEqual([[35, 30], [45, 160], [35, 30]]);
    expect(readBrief("Čep Ø20 × 50, materiál 11 600.").part!.material).toBe("ČSN 11600");
    expect(readBrief("Steel bar 300 x 50 x 15, S355.").part).toMatchObject({ length: 300, width: 50, thickness: 15 });
  });
  it("celková délka zvlášť, konce bez číslovky, délka před průměrem", () => {
    expect(seg("Hřídel Ø42 × 210 mm, konce osazené na Ø32 v délce 38 mm, materiál C45.")).toEqual([[32, 38], [42, 134], [32, 38]]);
    expect(seg("Hnací hřídel: celková délka 380, tělo Ø60, vlevo osazení Ø45 × 75, vpravo Ø50 × 65. Ocel 42CrMo4.")).toEqual([[45, 75], [60, 240], [50, 65]]);
    expect(seg("Shaft 300 mm long, diameter 45, with a 30 mm diameter shoulder 50 mm long on the right end. C45.")).toEqual([[45, 250], [30, 50]]);
    expect(seg("Hřídel Ø40 × 200, na levém konci čep Ø30 × 40, C45.")).not.toHaveLength(3);
    expect(readBrief("Hřídel Ø40 × 200, na levém konci čep Ø30 × 40, C45.").missing).not.toEqual([]);
  });
  it("strany u úseků mimo pořadí zleva doprava se nesmí slepit za sebe", () => {
    expect(seg("Abgesetzte Welle, C45, Ø50 × 250, linkes Ende Ø40 × 55, rechtes Ende Ø35 × 45.")).toEqual([[40, 55], [50, 150], [35, 45]]);
    expect(readBrief("Hřídel C45, Ø50 × 250, na levém konci Ø40 × 55, na pravém konci Ø35 × 45.").missing).not.toEqual([]);
    expect(seg("Hřídel C45: na levém konci Ø25 × 30, Ø35 × 60, na pravém konci Ø20 × 30.")).toEqual([[25, 30], [35, 60], [20, 30]]);
    expect(seg("Potřebuji hřídel Ø48 dlouhý 260 mm, oba konce osazené na Ø40 h6 v délce 45 mm. Ocel C45.")).toEqual([[40, 45], [48, 170], [40, 45]]);
  });
  it("dvojí výklad se nepostaví", () => {
    for (const b of ["Hřídel Ø40 × 200 s čepy Ø30 × 40 na obou koncích, C45.", "Hřídel Ø40 × 60, na obou koncích osazení Ø30 × 40.", "Hřídel Ø40 × 120 mezi osazeními, na obou koncích osazení Ø30 × 40.", "Hřídel Ø30 × 120, na obou koncích osazení Ø40 × 20."]) expect(readBrief(b).missing, b).not.toEqual([]);
    // vypsané úseky zůstávají, jak jsou
    expect(geomPhrases("Hřídel: Ø30 × 40, Ø40 × 60, Ø24 × 30, závit M24 délka 30 na pravém konci").text).toBe("Hřídel: Ø30 × 40, Ø40 × 60, Ø24 × 30, závit M24 délka 30 na pravém konci");
  });
});

describe("polohy v ose desky", () => {
  it("výčet x, výčet od levé hrany, první a rozteč", () => {
    const want = [[undefined, [[25, 30], [125, 30], [225, 30]]]];
    expect(pos("Deska 250 × 60 × 8, tři díry Ø10 skrz v ose na x = 25, 125, 225.")).toEqual(want);
    expect(pos("Plate 250 x 60 x 8, 3 holes Ø10 on the centreline at 25, 125 and 225 mm from the left edge.")).toEqual(want);
    expect(pos("Platte 250 × 60 × 8, drei Bohrungen Ø10 auf der Mittellinie bei x = 25, 125, 225.")).toEqual(want);
    expect(pos("Deska 250 × 60 × 8, 3 díry Ø10 v podélné ose, první 25 mm od levého okraje, rozteč 100.")).toEqual(want);
    expect(pos("Deska 250 × 60 × 8, v podélné ose 3 díry Ø10 na x = 25, 125 a 225.")).toEqual(want);
    expect(pos("Leiste 250 × 60 × 8, 3 Durchgangsbohrungen Ø10 in der Mittelachse, x = 25, 125, 225.")).toEqual(want);
    expect(pos("Deska 250 × 60 × 8, 3 díry Ø10 skrz na x = 25, 125, 225 a y = 30.")).toEqual(want);
  });
  it("rozteč od první díry, závity a obě krajní díry", () => {
    expect(pos("Flat bar 350 × 60 × 10, S355, 5 through holes Ø11 on the centre line starting 35 mm from the left end at 70 mm pitch.")).toEqual([[undefined, [[35, 30], [105, 30], [175, 30], [245, 30], [315, 30]]]]);
    expect(pos("Deska 200 × 80 × 10, hliník 6082, dva závity M8 skrz v podélné ose 30 mm od obou konců.")).toEqual([[undefined, [[30, 40], [170, 40]]]]);
  });
  it("obě díry stejně daleko od krajů", () => {
    expect(pos("Deska 200 × 100 × 15, C45, dvě díry Ø16 na podélné ose, každá 40 mm od kraje.")).toEqual([[undefined, [[40, 50], [160, 50]]]]);
    expect(readBrief("Deska 200 × 100 × 15, C45, tři díry Ø16 na podélné ose, každá 40 mm od kraje.").missing).not.toEqual([]);
  });
  it("bez osy a bez y, mimo desku nebo jiný počet = otázka", () => {
    for (const b of ["Deska 200 × 60 × 10, 3 díry Ø9 na x = 30, 100, 170.", "Deska 200 × 60 × 10, 3 díry Ø9 v ose na x = 30, 100, 270.", "Deska 200 × 60 × 10, 4 díry Ø9 v ose na x = 30, 100, 170.", "Deska 200 × 60 × 10, 3 díry Ø9 v příčné ose na x = 30, 100, 170."]) expect(readBrief(b).missing, b).not.toEqual([]);
  });
});

describe("díry v rameni úhelníku", () => {
  it("delší a kratší rameno, rozteč, obě ramena", () => {
    expect(pos(`${ANGLE} V delším rameni dvě díry Ø9, 15 mm od konce a 12 mm od bočních hran.`)).toEqual([["length", [[15, 12], [15, 48]]]]);
    const r = readBrief(`${ANGLE} V kratším rameni 2 díry Ø7 s roztečí 30, 12 mm od konce ramene.`);
    expect(r.part!.holes).toEqual([{ diameter: 7, leg: "height", positions: [[15, 38], [45, 38]] }]);
    expect(r.assumed.join()).toContain("souměrně");
    expect(partLines(r.part!).at(-1)).toBe("díra 7 skrz v 80 15 38 v 80 45 38 osa X");
    expect(pos("Sheet metal angle, legs 70 x 40, 50 wide, 2 mm thick, inside bend radius 2, S235. In each leg one Ø6.6 hole, 12 mm from the end, on the centreline of the leg.")).toEqual([["length", [[12, 25]]], ["height", [[25, 28]]]]);
  });
  it("anglický zápis s dvojtečkou, úhelník třemi rozměry", () => {
    expect(pos("Sheet metal bracket 90 × 60, width 70, thickness 3, bend radius 3, S235. Longer leg: two Ø9 holes, 15 mm from the end and 15 mm from the sides. Shorter leg: two Ø7 holes 30 mm apart, 12 mm from the end.")).toEqual([["length", [[15, 15], [15, 55]]], ["height", [[20, 48], [50, 48]]]]);
    expect(pos("Plechový úhelník 70 × 50 × 40 mm, tloušťka 2, poloměr ohybu 2, nerez 1.4301; v každém rameni jedna díra Ø6,5 uprostřed šířky, 12 mm od konce.")).toEqual([["length", [[12, 20]]], ["height", [[20, 38]]]]);
  });
  it("stejný Ø v obou ramenech: svislé rameno má vlastní pohled a kótu; víc děr se nevydává za jednu skupinu", () => {
    const part = (n: number) => ({ shape: "sheet_angle" as const, length: 70, height: 40, width: 50, thickness: 2, bend_radius: 2, holes: (["length", "height"] as const).map((leg) => ({ diameter: 6.6, leg, positions: Array.from({ length: n }, (_, i): [number, number] => (leg === "length" ? [12, 12 + 26 * i] : [12 + 26 * i, 28])) })) });
    expect(sheetLines(part(1), { number: "A", author: "MCAD" })).toContain("výkres kóta průměr pohled pravý střed 12 28 r 3,3");
    expect(sheetLines(part(2), { number: "A", author: "MCAD" })[0]).toBe("výkres z modelu");
  });
  it("bez kót, stejná ramena bez určení a cizí číslo = otázka", () => {
    for (const b of [`${ANGLE} V delším rameni dvě díry Ø9.`, `${ANGLE} V delším rameni dvě díry Ø9, 15 mm od konce.`, `${ANGLE} V delším rameni tři díry Ø9, 15 mm od konce a 12 mm od bočních hran.`, `${ANGLE.replace("80 × 50", "60 × 60")} V delším rameni dvě díry Ø9, 15 mm od konce a 12 mm od bočních hran.`, `${ANGLE} V delším rameni dvě díry Ø9, 15 mm od konce, 12 mm od bočních hran, 5 mm od čárky.`]) expect(readBrief(b).missing, b).not.toEqual([]);
    expect(readBrief(`${ANGLE} V delším rameni dvě díry Ø9.`).missing.join()).toContain("jak daleko");
    expect(pos("Kantwinkel aus 2 mm Blech, Schenkel 70 × 50, Breite 60, Biegeradius 2, S235. Kurzer Schenkel: 2 Bohrungen Ø6,6, 12 mm vom Ende, 15 mm von den Seitenkanten.")).toEqual([["height", [[15, 38], [45, 38]]]]);
    // díra v ohybu
    expect(() => partLines({ shape: "sheet_angle", length: 80, height: 50, width: 60, thickness: 3, bend_radius: 3, holes: [{ diameter: 9, leg: "height", positions: [[30, 8]] }] })).toThrow(/ohyb/);
  });
  it("palce a změny rozměru se nepřepisují", () => {
    const t = "Deska 25 × 6 × 1 cm, tři díry Ø1 cm v ose na x = 2, 12, 22 cm.";
    expect(geomPhrases(t).text).toBe(t);
  });
});
