/** SI28-02: zápis příkazů potrubí a hydraulika v češtině, angličtině a němčině. */
import { describe, expect, it } from "vitest";
import { flowLine } from "./line";
import { parseFlowLine } from "./parse";

const pipe = (t: string) => {
  const c = parseFlowLine(t);
  if (c?.k !== "pipe") throw new Error("není potrubí");
  return c;
};
const cyl = (t: string) => {
  const c = parseFlowLine(t);
  if (c?.k !== "cylinder") throw new Error("není válec");
  return c.in;
};
describe("rozbor řádku", () => {
  it("jednotky, úseky, odpory; stejný výsledek ve třech jazycích", () => {
    const c = pipe("potrubí voda 20 °C průtok 50 l/min průměr 25 délka 12 koleno 3 ventil kulový 2 převýšení 4 úsek průměr 40 délka 500 mm drsnost nerez dovoleno 0,5 bar graf");
    expect(c.chart).toBe(true);
    expect(c.in.fluid).toEqual({ kind: "water", t: 20 });
    expect(c.in.q!.v).toBeCloseTo(50 / 60_000, 12);
    expect(c.in.allow).toBeCloseTo(5e4, 6);
    expect(c.in.sections).toEqual([{ d: 0.025, l: 12, rise: 4, fittings: [{ id: "elbow", n: 3 }, { id: "ball", n: 2 }] }, { d: 0.04, l: 0.5, rise: 0, eps: 0.015 / 1000, fittings: [] }]);
    expect(pipe("pipe water 20 °C flow 50l/min diameter 25mm length 12 elbow 3 ball valve 2 rise 4 section diameter 40 length 500 mm roughness stainless allowed 0.5 bar chart")).toEqual(c);
    expect(pipe("rohrleitung wasser 20 °C durchfluss 50 l/min durchmesser 25 länge 12 bogen 3 kugelhahn 2 steigung 4 abschnitt durchmesser 40 länge 500 mm rauheit edelstahl zulässig 0,5 bar diagramm")).toEqual(c);
  });
  it("olej, vzduch s normálními litry, čerpadlo se sáním, vlastní kapalina", () => {
    expect(pipe("potrubí olej ISO VG 46 50 °C průtok 40 průměr 20 délka 3").in.fluid).toEqual({ kind: "oil", vg: 46, t: 50 });
    expect(pipe("potrubí olej HLP46 průtok 40 průměr 20 délka 3").in.fluid).toEqual({ kind: "oil", vg: 46 });
    for (const q of ["500 Nl/min", "500Nl/min", "30 Nm3/h"]) expect(pipe(`potrubí vzduch průtok ${q} tlak 6 bar průměr 12 délka 20`).in.q).toEqual({ v: expect.closeTo(500 / 60_000, 10), normal: true });
    const p = pipe("potrubí voda průtok 3 m3/h sání průměr 50 délka 2 převýšení 1,5 výtlak průměr 40 délka 20 čerpadlo účinnost 70 NPSH 3").in;
    expect(p.pump).toEqual({ eta: 0.7, npsh: 3 });
    expect(p.sections.map((s) => !!s.suction)).toEqual([true, false]);
    expect(pipe("potrubí kapalina hustota 1100 viskozita 5 mm2/s rychlost 2 průměr 25 délka 1 rychlost max 3").in).toMatchObject({ fluid: { kind: "liquid", rho: 1100, nu: expect.closeTo(5e-6, 12) }, v: 2, vmax: 3 });
    expect(pipe("potrubí voda průtok 10 trubka koleno").in.sections[0]).toMatchObject({ tube: true, fittings: [{ id: "elbow", n: 1 }] });
  });
  it("válec", () => {
    const a = cyl("hydraulika válec 63/36 tlak 160 bar průtok 40 l/min zdvih 400 síla 40 kN tahem");
    expect(a).toMatchObject({ D: 0.063, d: 0.036, stroke: 0.4, need: { f: 40_000, pull: true } });
    expect(cyl("hydraulics cylinder D 63 d 36 pressure 16 MPa flow 40 stroke 400 force 40 kN pull")).toEqual({ ...a, d: expect.closeTo(0.036, 12) });
  });
  it("chyba říká, co chybí; nic se nedoplní potichu", () => {
    expect(parseFlowLine("měřit těleso")).toBeNull();
    for (const [t, m] of [
      ["potrubí průtok 5 průměr 5 délka 1", /chybí kapalina/],
      ["potrubí voda průměr 5 délka 1", /chybí průtok/],
      ["potrubí voda průtok 5 délka 1", /chybí vnitřní průměr/],
      ["potrubí voda průtok 5 průměr 5", /chybí délka/],
      ["potrubí voda průtok 5 kg průměr 5 délka 1", /nerozumím „kg“/],
      ["potrubí voda průtok 5kg průměr 5 délka 1", /jednotku „kg“/],
      ["potrubí olej průtok 5 průměr 5 délka 1", /třída viskozity/],
      ["potrubí voda průtok 5 průměr 5 délka 1 ventil", /druh/],
      ["potrubí voda průtok 5 průměr 5 délka 1 koleno 45", /koleno45/],
      ["potrubí voda průtok 5 rychlost 1 průměr 5 délka 1", /jen jedno/],
      ["potrubí kapalina viskozita 5", /jednotku/],
      ["hydraulika válec 63/36", /chybí tlak/],
      ["hydraulika", /válec, servo, akumulátor, ráz, kroky nebo kapalinu/],
    ] as [string, RegExp][]) expect(() => parseFlowLine(t), t).toThrow(m);
  });
  it("řádek z okna dá po přečtení totéž zadání", () => {
    for (const t of [
      "potrubí olej 46 teplota 50 průtok 40 tlak 2 bar konec 1 bar rychlost max 4 čerpadlo účinnost 85 NPSH 2 sání průměr 40 délka 1,5 vtok zaoblený výtlak průměr 20 délka 8 drsnost 0.02 koleno závit 2 zpětný ventil Kv 12 2 úsek průměr 16 délka 1 převýšení -2 ventil sedlový t-odbočka graf",
      "potrubí vzduch průtok 500 Nl/min tlak 6 bar průměr 12 délka 20 drsnost plast dovoleno 0.1",
      "potrubí kapalina hustota 1100 viskozita 5 cP rozdíl tlaku 0.5 bar trubka koleno45 2 výtok",
      "hydraulika válec 63/36 tlak 160 rychlost 0.1 zdvih 400 síla 40 kN tahem protitlak 5 účinnost 95",
    ]) {
      const a = parseFlowLine(t)!;
      const b = parseFlowLine(flowLine(a))!;
      const r = (x: unknown) => JSON.parse(JSON.stringify(x, (_, v) => (typeof v === "number" ? Number(v.toPrecision(7)) : v)));
      expect(r(b), flowLine(a)).toEqual(r(a));
    }
  });
  it("vzory příkazu v angličtině a němčině jdou napsat tak, jak jsou v nápovědě", () => {
    for (const t of [
      "pipe water 20 °C flow 50 l/min pressure 6 bar diameter 25 length 12 elbow 3 ball valve 2 rise 4 section diameter 20 length 2 pump allowed 0.5 bar chart",
      "rohrleitung wasser 20 °C durchfluss 50 l/min druck 6 bar durchmesser 25 länge 12 bogen 3 kugelhahn 2 steigung 4 abschnitt durchmesser 20 länge 2 pumpe zulässig 0,5 bar diagramm",
      "pipe oil 46 difference 2 bar tube",
      "rohrleitung öl 46 differenz 2 bar rohr",
      "hydraulics cylinder 63/36 pressure 160 bar flow 40 l/min stroke 400 force 40 kN pull back-pressure 5 bar efficiency 95",
      "hydraulik zylinder 63/36 druck 160 bar geschwindigkeit 0,1 m/s hub 400 kraft 40 kN ziehend gegendruck 5 bar wirkungsgrad 95",
    ])
      expect(parseFlowLine(t), t).toBeTruthy();
  });
});
