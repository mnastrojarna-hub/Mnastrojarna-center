/**
 * Noční oprava 24. 12. (stopa gui, Q26-15): pomocná rovina / osa / bod vložené z GUI.
 *
 * Hlášení z prohlížeče: tlačítka Rovina / Osa / Bod (a přepnutí způsobu zadání ve formuláři) vložila prvek s nevybraným
 * odkazem (index −1, prázdné id) – prvek se hned nepostavil (✗ feature.failed) a GUI to nahlásilo jako chybu MCADu.
 * Hlídá se: (1) výchozí prvek se VŽDY postaví (bod = počátek, osa = Z, rovina = XY) a předvýběr se použije, (2) rozepsaný
 * prvek bez výběru má hlášku „co doplnit“, OK je zablokované a nic se nehlásí, (3) ztracený odkaz (index ≥ 0) je dál chyba.
 * Syntetická data, neutrální názvy, bez sítě.
 */
import { describe, expect, it } from "vitest";
import { newFeature } from "../defaults";
import { guiBuildReport } from "../gui-auto-report";
import type { Geo, Ref } from "../refs";
import { emptyDoc, type BuildResult, type CadDoc, type Feature } from "../types";
import { featureMissingInput } from "../w25gui216/missing-input";
import { datumFromSelection, datumMissingInput } from "./datum-input";

const F = (o: Record<string, unknown>) => ({ id: "x", name: "P", ...o }) as unknown as Feature;
const NOF = { kind: "face", index: -1 };
const NOE = { kind: "edge", index: -1 };
const NOV = { kind: "vertex", index: -1 };
const FACE = { kind: "face", index: 2 };
const EDGE = { kind: "edge", index: 4 };
const VTX = { kind: "vertex", index: 1 };
const datum = (planeDef?: unknown) => F({ type: "datum", origin: [0, 0, 0], normal: [0, 0, 1], xDir: [1, 0, 0], size: 100, ...(planeDef ? { planeDef } : {}) });
const axis = (def: unknown) => F({ type: "datumAxis", def, length: 100 });
const point = (ref: unknown) => F({ type: "datumPoint", ref });

describe("výchozí pomocný prvek z GUI se postaví bez výběru", () => {
  const doc = emptyDoc();
  it("bod = počátek souřadnic (dřív nevybraný vrchol −1 → ✗ hned po vložení)", () => {
    const f = newFeature(doc, "datumPoint");
    expect(f.type === "datumPoint" && f.ref).toEqual({ kind: "csys" });
    expect(datumMissingInput(f)).toBeNull();
  });
  it("osa = globální osa Z, rovina = bez odkazu (počátek + normála Z)", () => {
    const a = newFeature(doc, "datumAxis");
    expect(a.type === "datumAxis" && a.def).toEqual({ kind: "global", axis: "Z" });
    const p = newFeature(doc, "datum");
    expect(p.type === "datum" && p.planeDef).toBeUndefined();
    expect(p.type === "datum" && p.normal).toEqual([0, 0, 1]);
    expect(datumMissingInput(a)).toBeNull();
    expect(datumMissingInput(p)).toBeNull();
  });
});

describe("Umístit k mezi prvním a druhým kliknutím", () => {
  const place = (pairs: unknown) => F({ type: "ext", ext: "body.place", data: { body: "Čep", pairs } });
  it("rozdělaná dvojice je chybějící výběr a nehlásí se; úplná a ztracená ano", () => {
    expect(featureMissingInput(place([{ a: null, b: null }]))).toMatch(/^1\./);
    expect(featureMissingInput(place([{ a: FACE, b: null }]))).toMatch(/^2\./);
    expect(featureMissingInput(place([{ a: FACE, b: EDGE }, { a: FACE, b: NOF }]))).toMatch(/^2\./);
    expect(featureMissingInput(place([{ a: FACE, b: EDGE }]))).toBeNull();
    const report = (pairs: unknown) => guiBuildReport({ ...emptyDoc(), features: [place(pairs)] }, { status: [{ id: "x", ok: false, error: "nejde" }], metrics: undefined } as unknown as BuildResult, new Set());
    expect(report([{ a: FACE, b: null }])).toBeNull();
    expect(report([{ a: FACE, b: EDGE }])).not.toBeNull();
  });
});

describe("datumMissingInput – rozepsaný pomocný prvek bez výběru", () => {
  it.each([
    ["rovina od plochy", datum({ kind: "face", ref: NOF, offset: 0 }), /Plocha \/ pomocná rovina/],
    ["rovina 3 body – první", datum({ kind: "threePoints", a: NOV, b: NOV, c: NOV }), /1\. bod/],
    ["rovina 3 body – třetí", datum({ kind: "threePoints", a: VTX, b: VTX, c: NOV }), /3\. bod/],
    ["rovina bod + přímka", datum({ kind: "pointLine", p: VTX, line: NOE }), /Přímka \(hrana\)/],
    ["rovina bod + normála", datum({ kind: "pointNormal", p: NOV, dir: { kind: "axis", axis: "Z" } }), /Bod/],
    ["rovina bod + normála podél hrany", datum({ kind: "pointNormal", p: VTX, dir: { kind: "edge", ref: NOE } }), /Normála/],
    ["rovina pod úhlem", datum({ kind: "angle", face: FACE, edge: NOE, deg: 30 }), /Hrana \(osa otáčení\)/],
    ["střední rovina", datum({ kind: "mid", a: FACE, b: NOF }), /2\. plocha/],
    ["tečná k válci", datum({ kind: "tangentCyl", face: NOF, through: NOF }), /Válcová plocha/],
    ["kolmá na křivku", datum({ kind: "normalToCurve", curve: EDGE, at: NOV }), /Bod na křivce/],
    ["dvě hrany", datum({ kind: "twoEdges", a: NOE, b: NOE }), /1\. hrana/],
    ["odsazená od pomocné roviny", datum({ kind: "datum", featureId: "", offset: 0 }), /pomocnou rovinu/],
    ["osa hranou", axis({ kind: "edge", ref: NOE }), /Přímá hrana/],
    ["osa válce", axis({ kind: "cylFace", ref: NOF }), /Válcová \/ kuželová plocha/],
    ["osa 2 body", axis({ kind: "twoPoints", a: VTX, b: NOV }), /Druhý bod/],
    ["osa průsečnice rovin", axis({ kind: "twoPlanes", a: NOF, b: NOF }), /1\. rovina/],
    ["osa = normála pomocné roviny", axis({ kind: "datum", featureId: "" }), /pomocnou rovinu/],
    ["osa = jiná pomocná osa", axis({ kind: "datumAxis", featureId: "" }), /pomocnou osu/],
    ["bod bez výběru", point(NOV), /Bod/],
    ["bod – střed mezi body, druhý chybí", point({ kind: "derived", op: "mid", args: [VTX, NOV] }), /Bod/],
    ["souřadný systém bez počátku", F({ type: "csys", origin: NOV, xDir: { kind: "axis", axis: "X" }, zDir: { kind: "axis", axis: "Z" } }), /Počátek/],
  ])("%s → hláška, co doplnit", (_n, f, re) => {
    const m = datumMissingInput(f);
    expect(m).toMatch(re);
    expect(featureMissingInput(f)).toBe(m); // formulář (OK zablokované) i hlášení berou totéž
  });

  it.each([
    ["rovina ručně", datum()],
    ["základní rovina", datum({ kind: "base", name: "XY", offset: 10 })],
    ["rovina od plochy", datum({ kind: "face", ref: FACE, offset: 5 })],
    ["rovina od pomocné roviny", datum({ kind: "datum", featureId: "r1", offset: 0 })],
    ["osa globální", axis({ kind: "global", axis: "X" })],
    ["osa hranou", axis({ kind: "edge", ref: EDGE })],
    ["bod = počátek", point({ kind: "csys" })],
    ["bod souřadnicemi", point({ kind: "xyz", p: [1, 2, 3] })],
    ["bod = vrchol", point(VTX)],
    // ztracený odkaz (index mimo těleso, smazaná rovina) NENÍ chybějící výběr – zůstává ✗ a hlásí se
    ["bod = vrchol, který v tělese není", point({ kind: "vertex", index: 999 })],
    ["rovina od smazané roviny", datum({ kind: "datum", featureId: "smazana", offset: 0 })],
  ])("%s → úplné zadání", (_n, f) => {
    expect(datumMissingInput(f)).toBeNull();
  });

  it("díl bez tělesa: hláška neradí klikat do modelu, ale vytvořit tvar nebo zvolit jiný způsob", () => {
    const f = datum({ kind: "face", ref: NOF, offset: 0 });
    expect(datumMissingInput(f)).toMatch(/klikněte na ně a pak na plochu v modelu/);
    const m = datumMissingInput(f, { noBody: true });
    expect(m).toMatch(/potřebuje těleso – nejdřív vytvořte tvar, nebo zvolte jiný způsob zadání/);
    expect(featureMissingInput(f, { noBody: true })).toBe(m);
    // seznam pomocných rovin na tělese nezávisí
    expect(datumMissingInput(datum({ kind: "datum", featureId: "" }), { noBody: true })).toMatch(/v seznamu zvolte pomocnou rovinu/);
  });

  it("jiné prvky tato funkce neposuzuje", () => {
    expect(datumMissingInput(F({ type: "box", size: [1, 1, 1], position: [0, 0, 0], centered: false, mode: "new" }))).toBeNull();
  });
});

describe("automatické hlášení z GUI – rozepsaný pomocný prvek není chyba MCADu", () => {
  const docOf = (f: Feature): CadDoc => ({ ...emptyDoc(), features: [f] });
  const failed = (f: Feature) => ({ status: [{ id: f.id, ok: false, error: "x" }], metrics: undefined }) as unknown as BuildResult;
  it.each([
    ["rovina", datum({ kind: "face", ref: NOF, offset: 0 })],
    ["osa", axis({ kind: "edge", ref: NOE })],
    ["bod", point(NOV)],
  ])("%s bez výběru se nehlásí", (_n, f) => {
    expect(guiBuildReport(docOf(f), failed(f), new Set())).toBeNull();
  });
  it("skutečné selhání (úplné zadání, stavba ✗) se hlásí dál", () => {
    const f = point({ kind: "vertex", index: 999 });
    const g = guiBuildReport(docOf(f), failed(f), new Set());
    expect(g?.report.entries[0]?.code).toBe("feature.failed");
  });
});

describe("datumFromSelection – předvýběr určí pomocný prvek", () => {
  const planar: Geo = { point: [0, 0, 5], dir: [0, 0, 1], plane: { origin: [0, 0, 5], normal: [0, 0, 1], xDir: [1, 0, 0] } };
  const cyl: Geo = { point: [0, 0, 0], dir: [0, 0, 1], plane: { origin: [0, 0, 0], normal: [0, 0, 1], xDir: [1, 0, 0] }, radius: 8 };
  const line: Geo = { point: [0, 0, 0], dir: [1, 0, 0] };
  const R = (r: unknown) => r as Ref;
  it("bod: vrchol, hrana (uchopený bod, jinak střed), plocha (střed)", () => {
    expect(datumFromSelection("datumPoint", [{ ref: R(VTX) }])).toEqual({ ref: VTX });
    expect(datumFromSelection("datumPoint", [{ ref: R(EDGE) }])).toEqual({ ref: { ...EDGE, at: "mid" } });
    expect(datumFromSelection("datumPoint", [{ ref: R({ ...EDGE, at: "center" }) }])).toEqual({ ref: { ...EDGE, at: "center" } });
    expect(datumFromSelection("datumPoint", [{ ref: R(FACE) }])).toEqual({ ref: FACE });
  });
  it("osa: hrana, válcová plocha, dva vrcholy, dvě rovinné plochy", () => {
    expect(datumFromSelection("datumAxis", [{ ref: R(EDGE), geo: line }])).toEqual({ def: { kind: "edge", ref: EDGE } });
    expect(datumFromSelection("datumAxis", [{ ref: R(FACE), geo: cyl }])).toEqual({ def: { kind: "cylFace", ref: FACE } });
    expect(datumFromSelection("datumAxis", [{ ref: R(VTX) }, { ref: R({ kind: "vertex", index: 5 }) }])).toEqual({ def: { kind: "twoPoints", a: VTX, b: { kind: "vertex", index: 5 } } });
    expect(datumFromSelection("datumAxis", [{ ref: R(FACE), geo: planar }, { ref: R({ kind: "face", index: 3 }), geo: planar }])).toEqual({ def: { kind: "twoPlanes", a: FACE, b: { kind: "face", index: 3 } } });
  });
  it("rovina: rovinná plocha (odsazení 0), tři vrcholy, bod + hrana", () => {
    expect(datumFromSelection("datum", [{ ref: R(FACE), geo: planar }])).toEqual({ planeDef: { kind: "face", ref: FACE, offset: 0 } });
    const v = [VTX, { kind: "vertex", index: 2 }, { kind: "vertex", index: 3 }];
    expect(datumFromSelection("datum", v.map((ref) => ({ ref: R(ref) })))).toEqual({ planeDef: { kind: "threePoints", a: v[0], b: v[1], c: v[2] } });
    expect(datumFromSelection("datum", [{ ref: R(VTX) }, { ref: R(EDGE), geo: line }])).toEqual({ planeDef: { kind: "pointLine", p: VTX, line: EDGE } });
  });
  it("výběr, který prvek neurčí, nic nemění (prvek zůstane na výchozím, které se postaví)", () => {
    expect(datumFromSelection("datum", [])).toBeNull();
    expect(datumFromSelection("datumAxis", [])).toBeNull();
    expect(datumFromSelection("datumPoint", [])).toBeNull();
    expect(datumFromSelection("datum", [{ ref: R(FACE), geo: cyl }])).toBeNull(); // válcová plocha rovinu neurčí
    expect(datumFromSelection("datum", [{ ref: R(FACE) }])).toBeNull(); // geometrie neznámá – nehádat
    expect(datumFromSelection("datumAxis", [{ ref: R(FACE), geo: planar }])).toBeNull(); // rovinná plocha osu nemá
    expect(datumFromSelection("datumAxis", [{ ref: R(FACE), geo: planar }, { ref: R(FACE), geo: cyl }])).toBeNull();
  });
});
