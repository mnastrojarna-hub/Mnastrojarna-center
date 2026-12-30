/** čtení běžné věty strojaře po částech (AG28-02): pořadí slov, tři jazyky, otázka místo tichého omylu */
import { describe, expect, it } from "vitest";
import { readBrief } from "../w28agenti/brief-read";
import { unknownWords } from "./frame";

const part = (t: string) => {
  const r = readBrief(t);
  expect(r.missing, t).toEqual([]);
  return r.part!;
};
const asks = (t: string) => readBrief(t).missing.join(" | ");

describe("věta strojaře → díl", () => {
  it("pořadí slov a jazyk na výsledku nic nemění: deska s dírami", () => {
    const all = [
      "Deska 120 × 80 × 15, C45, 4× díra Ø9 v rozích 12 mm od hran, uprostřed díra Ø30 H7",
      "C45 deska, uprostřed otvor Ø30 H7, čtyři díry Ø9 12 mm od hran, rozměr 120x80x15",
      "Plate 120x80x15, C45, center hole 30 H7, four 9 mm holes 12 mm from the edges",
      "Platte 120x80x15, C45, Mittelbohrung 30 H7, 4 Bohrungen Ø9 je 12 mm vom Rand",
    ].map(part);
    for (const p of all) {
      expect(p).toMatchObject({ shape: "plate", length: 120, width: 80, thickness: 15, material: "C45", tolerances: [{ diameter: 30, fit: "H7" }] });
      const h = [...p.holes!].sort((a, b) => a.diameter! - b.diameter!);
      expect(h.map((x) => [x.diameter, x.positions!.length])).toEqual([[9, 4], [30, 1]]);
      expect(h[0].positions!.map((q) => q.join(";")).sort()).toEqual(["108;12", "108;68", "12;12", "12;68"]);
      expect(h[1].positions).toEqual([[60, 40]]);
    }
  });

  it("kroužek slovy před číslem i za číslem", () => {
    for (const t of ["Distanzring außen 90, innen 60 H7, Höhe 15, 42CrMo4", "Ring 90 mm Außendurchmesser, 60 mm Innendurchmesser H7, 15 mm hoch, 42CrMo4", "Ring 90 OD, 60 H7 ID, 15 thick, 42CrMo4", "Ring Ø90 außen, Ø60 H7 innen, 15 hoch, 42CrMo4", "Kroužek vnější Ø90, vnitřní Ø60 H7, výška 15, 42CrMo4", "Podložka Ø90/Ø60 H7 × 15, 42CrMo4"]) {
      const p = part(t);
      expect([p.diameter, p.inner_diameter ?? p.holes?.[0].diameter, p.length ?? p.thickness], t).toEqual([90, 60, 15]);
    }
  });

  it("„40 mm diameter 60 mm high“ je Ø40 × 60, ne Ø60 × 40", () => {
    const p = part("Cylinder 40 mm diameter 60 mm high, C45");
    expect([p.diameter ?? p.segments![0].diameter, p.thickness ?? p.segments![0].length]).toEqual([40, 60]);
  });

  it("drsnost obou čel a rovinnost jsou na plochách, ne v razítku", () => {
    const p = part("Podložka Ø60/Ø32 × 8, C45, čelní plochy Ra 1,6, rovinnost spodní plochy 0,02");
    expect(p.roughness).toBeUndefined();
    expect(p.faces).toEqual(expect.arrayContaining([{ side: "bottom", roughness: 1.6, flatness: 0.02 }, { side: "top", roughness: 1.6 }]));
  });

  it("drážka pro pero: hloubka z normy, poloha uprostřed jako přiznaný předpoklad", () => {
    const r = readBrief("Hřídel Ø30 h6 délka 120 s drážkou pro pero 8 P9 délka 40");
    expect(r.missing).toEqual([]);
    expect(r.part!.keyway).toMatchObject({ width: 8, length: 40, depth: 4, center: 60 });
    expect(r.assumed.join(" ")).toMatch(/4/);
  });

  it("stejný průměr s různým uložením patří úsekům", () => {
    const p = part("Osazený hřídel Ø20 k6 × 30, Ø28 × 10, Ø20 h6 × 40, C45");
    expect(p.segments!.map((s) => [s.diameter, s.length, s.fit])).toEqual([[20, 30, "k6"], [28, 10, undefined], [20, 40, "h6"]]);
  });
});

describe("radši se zeptat", () => {
  it("chybějící rozměr nebo poloha je otázka", () => {
    expect(asks("Deska 120 × 80, C45")).toMatch(/tloušťka/);
    expect(asks("Deska 120 × 80 × 10, 3 díry Ø9, C45")).toMatch(/poloh/);
    expect(asks("Hřídel Ø30, C45")).not.toBe("");
    expect(asks("Hřídel Ø30 × 100, drážka pro pero 8 P9, C45")).not.toBe("");
  });
  it("tisíce „1.200“ se nehádají a palce se nečtou jako milimetry", () => {
    expect(part("Deska 1 200 × 300 × 20").length).toBe(1200);
    expect(readBrief("Plate 4 in x 3 in x 0.5 in").part?.length ?? 101.6).toBeCloseTo(101.6);
  });
  it("číslo u neznámého slova nesmí projít jen shodou s dopočtenou polohou", () => {
    expect(unknownWords("Deska 100 × 60 × 10, blabla 50").near).toEqual([50]);
    expect(asks("Deska 100 × 60 × 10, díra Ø12 uprostřed, blabla 50, C45")).toMatch(/50/);
  });
  it("neznámé slovo bez čísla se přizná", () => {
    expect([...readBrief("Deska 100 × 60 × 10, blabla, C45").assumed, asks("Deska 100 × 60 × 10, blabla, C45")].join(" ")).toMatch(/blabla/);
  });
});

describe("další běžné zápisy", () => {
  it("rozměry s „na“, „mal“, lomítky, slovy i D= a tl=", () => {
    for (const t of ["Destička 60 na 40 tloušťky 8, C45", "Platte 60 mal 40 mal 8, C45", "Kvádr 60/40/8 mm, C45", "Plate, 8 mm thick, 60 long and 40 wide, C45"])
      expect(part(t), t).toMatchObject({ shape: "plate", length: 60, width: 40, thickness: 8, material: "C45" });
    const p = part("Kruhová příruba D=120, tl=16, díra d=40, 4 otvory pr. 11 na kružnici pr. 90, S355");
    expect(p).toMatchObject({ shape: "disc", diameter: 120, thickness: 16 });
    expect(p.holes!.map((h) => [h.diameter, h.pitch_circle?.diameter])).toEqual([[40, undefined], [11, 90]]);
  });
  it("„12 mm in S235“ není palec", () => {
    expect(part("Square plate 120 x 120 x 12 mm in S235, central hole 40 mm, 4x 9 mm holes on 100 mm bolt circle")).toMatchObject({ length: 120, thickness: 12, material: "S235" });
    expect(part("Plate 120 x 80 x 12 in C45")).toMatchObject({ length: 120, thickness: 12, material: "C45" });
  });
  it("díra pro šroub není závit", () => {
    for (const t of ["Deska 250 × 150 × 20, S355, 4 průchozí díry pro M12, 20 mm od hran", "Grundplatte 250x150x20, S355, 4 Durchgangsbohrungen für M12, 20 mm von den Kanten"]) {
      const h = part(t).holes![0];
      expect([h.thread, h.diameter], t).toEqual([undefined, 13.5]);
    }
    const z = part("Víko Ø90 × 12, S235, 4 díry 6,6 se zahloubením pro šroub M6 na kružnici Ø70").holes![0];
    expect([z.thread, z.diameter, z.pitch_circle]).toEqual([undefined, 6.6, { diameter: 70, count: 4 }]);
    expect(part("Deska 250 × 150 × 20, S355, 4 závity M12, 20 mm od hran").holes![0].thread).toBe("M12");
  });
  it("čep na konci hřídele: délka zadaná slovem je celková a přizná se", () => {
    for (const t of ["Hřídel délka 200, průměr 35, na levém konci čep Ø25 h6 dlouhý 40, C45", "Shaft 35 mm diameter, 200 mm long, with a 25 h6 journal 40 long on the left end, C45"])
      expect(part(t).segments!.map((s) => [s.diameter, s.length]), t).toEqual([[25, 40], [35, 160]]);
    expect(readBrief("Hřídel Ø40 × 180, na pravém konci osazení Ø30 × 40, C45").assumed.join()).toMatch(/celková délka/);
  });
  it("první díra od kraje a rozteč; řada mimo desku je otázka", () => {
    expect(part("Lišta 300 × 40 × 15, S235, 5 děr Ø9 v řadě uprostřed šířky, rozteč 60, první 30 od kraje").holes![0].positions!.map((q) => q[0])).toEqual([30, 90, 150, 210, 270]);
    expect(asks("Lišta 300 × 40 × 15, S235, 5 děr Ø9 v řadě uprostřed šířky, rozteč 80, první 30 od kraje")).not.toBe("");
  });
  it("trubka Ø × stěna a drsnost na lagrových sedlech", () => {
    expect(part("Rohr Ø48,3 x 3,2, Länge 500, S235")).toMatchObject({ diameter: 48.3, inner_diameter: 41.9, length: 500 });
    const w = part("Abgesetzte Welle Ø25 k6 x 30, Ø32 x 50, Ø25 k6 x 30, C45, Ra 0,8 an den Lagersitzen");
    expect([w.roughness, w.surfaces]).toEqual([undefined, [{ diameter: 25, roughness: 0.8 }]]);
  });
  it("sražení jen horních hran se nesmí tiše rozšířit na všechny", () => expect(asks("Block 100x60x50 with chamfer 2x45 on all top edges, S355")).not.toBe(""));
  it("název před pomlčkou nevadí, ozubené kolo se ale nepřejde", () => {
    expect(part("Držák - deska 80 × 60 × 10, C45")).toMatchObject({ length: 80 });
    expect(asks("Ozubené kolo: Ø80 × 20, C45")).not.toBe("");
  });
});
