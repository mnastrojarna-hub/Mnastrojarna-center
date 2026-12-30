/**
 * Vlna 25 kolo 18 (pravda): zdroj každé hodnoty (R23) a detektor překryvů na všechny prvky listu (NS18-03).
 * Jen syntetické neutrální texty a geometrie.
 */
import { describe, expect, it, beforeAll } from "vitest";
import { setLang } from "../i18n";
import type { DText, Poly } from "../drawing";
import { approxValues, approxPositions, withoutApprox } from "./approx";
import { deferClauses } from "./defer";
import { materialSource } from "./material-source";
import { sourceGaps, sourceVerdict, type SourceIn } from "./value-source";
import { allElementOverlaps } from "./overlap-all";
import { sheetOverlaps } from "../drawing-overlaps";
import { materialClass } from "../agent-strict";
import type { Vec3 } from "../types";

beforeAll(() => setLang("cs"));

const box = (x: number, y: number, z: number): [Vec3, Vec3] => [
  [0, 0, 0],
  [x, y, z],
];
const base = (briefs: string[], over: Partial<SourceIn> = {}): SourceIn => ({ briefs, doc: { material: "steel", materialName: undefined, kind: "part" }, sourced: [], prodSheet: true, modelValues: [], discretion: false, ...over });

describe("přibližné hodnoty (cca / about / etwa)", () => {
  it("najde čísla a řetězce A × B za značkou přibližnosti ve všech jazycích", () => {
    expect(approxValues(["Deska cca 80 × 50 × 10 mm"]).map((a) => a.v)).toEqual([80, 50, 10]);
    expect(approxValues(["plate about 120 mm long"]).map((a) => a.v)).toEqual([120]);
    expect(approxValues(["Bohrung etwa Ø10"]).map((a) => a.v)).toEqual([10]);
    expect(approxValues(["Deska 80 × 50 × 10 mm"])).toEqual([]);
    expect(withoutApprox(["Deska cca 80 × 50, tloušťka 10"])[0]).not.toMatch(/80/);
    expect(approxPositions(["hole roughly in the middle"]).length).toBe(1);
  });
});

describe("odklad hodnoty v zadání", () => {
  it("upřesní / TBD / Kunde liefert / dle vzorku → odklad; negace ne", () => {
    expect(deferClauses(["Deska 80 × 50 × 10, díra Ø8 – polohu upřesní zákazník"]).map((c) => c.why)).toEqual(["verify"]);
    expect(deferClauses(["Plate 80 x 50 x 10, hole position TBD"]).length).toBe(1);
    expect(deferClauses(["Platte 80 x 50 x 10, Bohrungsabstand folgt"]).length).toBe(1);
    expect(deferClauses(["Kroužek dle vzorku"]).map((c) => c.why)).toEqual(["outside"]);
    expect(deferClauses(["Deska 80 × 50 × 10, není třeba nic upřesňovat"])).toEqual([]);
  });
  it("pozdější zadání se stejným slovem a číslem odklad uzavře", () => {
    expect(deferClauses(["díra Ø8, polohu upřesní zákazník", "poloha díry 20 od hrany"])).toEqual([]);
  });
});

describe("materiál a jeho zdroj", () => {
  it("klíčové slovo v libovolné velikosti písmen, hodnota začíná číslicí nebo verzálkou", () => {
    const n = (b: string) => materialSource([b]).given.length + materialSource([b]).loose.length;
    expect(n("Materiál 11 523")).toBe(1);
    expect(n("MATERIÁL 1.4301")).toBe(1);
    expect(materialSource(["Werkstoff VDSiCr"]).loose).toEqual(["VDSiCr"]);
    expect(materialSource(["Property class 12.9"]).loose).toEqual(["12.9"]);
    expect(materialSource(["Werkstoff: Kunde liefert"]).loose).toEqual([]);
    expect(materialSource(["deska 80 × 50 × 10"]).kind).toBeFalsy();
    // druh za klíčovým slovem není volné označení: „Werkstoff Stahl“ = druh ocel, model „Ocel“ ho splní
    for (const b of ["Platte 100 × 60 × 8. Werkstoff Stahl.", "Plate. Material Steel.", "Deska. Materiál Ocel."]) {
      expect(materialSource([b]).loose, b).toEqual([]);
      expect(materialSource([b]).kind, b).toBe("ocel");
    }
  });
  it("materiály 12.9, VDSiCr, DC01, A2-70 mají třídu (hustota se nepředpokládá)", () => {
    expect(materialClass("12.9")).toBe("ocel");
    expect(materialClass("10.9")).toBe("ocel");
    expect(materialClass("VDSiCr")).toBe("ocel");
    expect(materialClass("DC01")).toBe("ocel");
    expect(materialClass("A2-70")).toBe("nerez");
  });
});

describe("sourceGaps – hodnota bez zdroje je otevřený bod", () => {
  it("materiál bez zdroje na výrobním listu → bod + otázka; se zdrojem ne", () => {
    const g = sourceGaps(base(["Deska 80 × 50 × 10 mm"], { measured: { bbox: box(80, 50, 10), holes: [] } }));
    expect(g.map((x) => x.kind)).toEqual(["material"]);
    expect(sourceGaps(base(["Deska 80 × 50 × 10 mm, materiál S235"], { doc: { material: "steel", materialName: "S235", kind: "part" }, measured: { bbox: box(80, 50, 10), holes: [] } }))).toEqual([]);
  });
  it("tloušťka bez zdroje (číslo jiné role – průměr díry) → envelope", () => {
    const g = sourceGaps(base(["Deska 80 × 50, díra Ø10 uprostřed, materiál S235"], { doc: { material: "steel", materialName: "S235", kind: "part" }, measured: { bbox: box(80, 50, 10), holes: [] } }));
    expect(g.map((x) => x.kind)).toEqual(["envelope"]);
  });
  it("přibližný rozměr použitý jako přesný → approx", () => {
    const g = sourceGaps(base(["Deska cca 80 × 50 × 10 mm, materiál S235"], { doc: { material: "steel", materialName: "S235", kind: "part" }, modelValues: [80, 50, 10], measured: { bbox: box(80, 50, 10), holes: [] } }));
    expect(g.filter((x) => x.kind === "approx").length).toBe(1);
  });
  it("sourceVerdict přidá K POTVRZENÍ (A21), pending a otázky", () => {
    const v = { open: [] as string[], pending: 0, added: 0, mismatch: 0, discretion: false } as never as Parameters<typeof sourceVerdict>[0];
    sourceVerdict(v, sourceGaps(base(["Deska 80 × 50 × 10 mm"], { measured: { bbox: box(80, 50, 10), holes: [] } })));
    expect(v.pending).toBe(1);
    expect(v.open[0]).toMatch(/^K POTVRZENÍ \(A21\): hodnota bez zdroje/);
    expect(v.asks?.length).toBe(1);
  });
});

describe("NS18-03 – překryvy na všech prvcích listu", () => {
  // kóta Ø10 h6 (jednotka dim:a) s úchylkou za hodnotou přes vlastní pravou vynášecí čáru; svislá kóta dim:b; značka drsnosti
  const polys: Poly[] = [
    { pts: [[54, 124], [54, 132.5]], layer: "dim", u: "dim:a" },
    { pts: [[74, 124], [74, 132.5]], layer: "dim", u: "dim:a" },
    { pts: [[54, 131], [74, 131]], layer: "dim", u: "dim:a" },
    { pts: [[54, 131], [57, 130.2], [57, 131.8], [54, 131]], layer: "dim", u: "dim:a", fill: true },
    { pts: [[74, 131], [71, 131.8], [71, 130.2], [74, 131]], layer: "dim", u: "dim:a", fill: true },
    { pts: [[92, 29], [92, 123]], layer: "dim", u: "dim:b" },
    { pts: [[92, 123], [91.2, 120], [92.8, 120], [92, 123]], layer: "dim", u: "dim:b", fill: true },
    { pts: [[85.1, 120], [88, 125], [93.8, 115]], layer: "dim", u: "roughness:r" },
    { pts: [[93.8, 115], [105.8, 115]], layer: "dim", u: "roughness:r" },
  ];
  const texts: DText[] = [
    { x: 64, y: 129.8, s: "Ø10 h6", size: 3.5, anchor: "middle", layer: "dim", u: "dim:a" },
    { x: 71.3, y: 129.8, s: "(0/−0,009)", size: 2.5, anchor: "start", layer: "dim", u: "dim:a" },
    { x: 90.8, y: 76, s: "47", size: 3.5, anchor: "middle", rotate: -90, layer: "dim", u: "dim:b" },
  ] as DText[];
  it("úchylka × vlastní vynášecí čára a značka drsnosti × čára kóty jsou překryv listu", () => {
    const h = allElementOverlaps({ polys, texts });
    expect(h.some((x) => x.kind === "text-ext" && x.what.includes("(0/−0,009)"))).toBe(true);
    expect(h.some((x) => x.kind === "mark-dim")).toBe(true);
    const o = sheetOverlaps({ polys, texts });
    expect(o.byKind["text-ext"]).toBe(1);
    expect(o.byKind["mark-dim"]).toBeGreaterThan(0);
  });
  it("bez překryvu: hodnota mezi vynášecími čarami, značka stranou – 0", () => {
    const clean = sheetOverlaps({ polys: polys.filter((p) => !p.u?.startsWith("roughness")), texts: texts.filter((t) => !t.s.startsWith("(")) });
    expect(clean.total).toBe(0);
    // značka postavená koncem na vynášecí čáru (dotyk) se nepočítá
    const touch = allElementOverlaps({ polys: [...polys.slice(0, 6), { pts: [[92, 60], [95, 55], [101, 65]], layer: "dim", u: "roughness:t" }], texts: [] });
    expect(touch).toEqual([]);
  });
  it("značka postavená NA kótu (hrot v prodloužení její kótovací čáry) – rameno přes vlastní vynášecí čáru není překryv, čára jiné kóty ano", () => {
    // parita 86-w23-round3: „výkres značka drsnost … na 100“ – hrot 2 mm za koncem kótovací čáry, rameno přes vynášecí čáru téže kóty
    const host: Poly[] = [
      { pts: [[44, 141], [44, 149.5]], layer: "dim", u: "dim:h" },
      { pts: [[144, 141], [144, 149.5]], layer: "dim", u: "dim:h" },
      { pts: [[44, 148], [144, 148]], layer: "dim", u: "dim:h" },
      { pts: [[144, 148], [141, 148.8], [141, 147.2], [144, 148]], layer: "dim", u: "dim:h", fill: true },
      { pts: [[143.1, 143], [146, 148], [151.8, 138]], layer: "dim", u: "roughness:h" },
      { pts: [[151.8, 138], [163.8, 138]], layer: "dim", u: "roughness:h" },
    ];
    expect(allElementOverlaps({ polys: host, texts: [] })).toEqual([]);
    const other = allElementOverlaps({ polys: [...host, { pts: [[148, 130], [148, 150]], layer: "dim", u: "dim:o" }], texts: [] });
    expect(other.map((x) => x.kind)).toEqual(["mark-dim"]);
    // vlna 26 (A4): rovný odkaz značky na plochu smí napříč přejít tenkou vynášecí čáru jiné kóty; vlna 28 (BD28-14): i kótovací čáru (plocha za celkovým rozměrem); šipku, text ani šikmo ne
    const dim: Poly[] = [
      { pts: [[20, 30], [80, 30]], layer: "dim", u: "dim:v" }, // vynášecí čára
      { pts: [[22, 30], [22, 70]], layer: "dim", u: "dim:v" }, // kótovací čára
      { pts: [[22, 30], [21.2, 33], [22.8, 33], [22, 30]], layer: "dim", u: "dim:v", fill: true },
    ];
    const lead = (a: [number, number], b: [number, number]): Poly[] => {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const [ux, uy] = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      return [{ pts: [a, b], layer: "dim", u: "roughness:q" }, { pts: [a, [a[0] + 3 * ux - 0.8 * uy, a[1] + 3 * uy + 0.8 * ux], [a[0] + 3 * ux + 0.8 * uy, a[1] + 3 * uy - 0.8 * ux], a], layer: "dim", u: "roughness:q", fill: true }];
    };
    expect(allElementOverlaps({ polys: [...dim, ...lead([50, 40], [52, 20])], texts: [] })).toEqual([]);
    expect(allElementOverlaps({ polys: [...dim, ...lead([50, 40], [52, 20])], texts: [] }, true).length).toBe(1);
    expect(allElementOverlaps({ polys: [...dim, ...lead([40, 50], [5, 45])], texts: [] })).toEqual([]); // napříč kótovací čárou
    expect(allElementOverlaps({ polys: [...dim, ...lead([40, 50], [5, 45])], texts: [] }, true).length).toBe(1);
    expect(allElementOverlaps({ polys: [...dim, ...lead([26, 66], [18, 36])], texts: [] }).length).toBe(1); // skoro podél kótovací čáry
    expect(allElementOverlaps({ polys: [...dim, ...lead([40, 32], [5, 31.5])], texts: [] }).length).toBe(1); // přes šipku kóty
    expect(allElementOverlaps({ polys: [...dim, ...lead([60, 34], [30, 26])], texts: [] }).length).toBe(1); // skoro podél
    expect(other[0].what).toMatch(/čára kóty o/);
  });
});
