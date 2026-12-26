/**
 * Vlna 25 kolo 16 (stopa gui2, GUI16-08): zaoblení bez vybraných hran nesmí jít potvrdit a chybějící výběr uživatele se
 * nehlásí jako chyba MNCADu (kind=bug, feature.failed). Totéž pro ostatní prvky s povinným výběrem. Neutrální názvy, bez sítě.
 */
import { describe, expect, it } from "vitest";
import { guiBuildReport } from "../gui-auto-report";
import { emptyDoc, type BuildResult, type CadDoc, type Feature } from "../types";
import { featureMissingInput, missingInputOkText } from "./missing-input";

const F = (o: Record<string, unknown>) => ({ id: "x", name: "P", ...o }) as unknown as Feature;
const FACE = { kind: "face", index: 2 };
const NOFACE = { kind: "face", index: -1 };

describe("featureMissingInput – povinný výběr uživatele", () => {
  it.each([
    [{ type: "fillet", radius: 2, edges: [] }, /hrany/],
    [{ type: "fillet", radius: 2, edges: [], kind: "asymmetric" }, /hrany/],
    [{ type: "fillet", radius: 2, edges: [], kind: "faceFace" }, /první sadu ploch/],
    [{ type: "fillet", radius: 2, edges: [], kind: "faceFace", faces: [1] }, /druhou sadu ploch/],
    [{ type: "fillet", radius: 2, edges: [], kind: "fullRound", faceRefs: [NOFACE] }, /boční plochu 1/],
    [{ type: "chamfer", distance: 1, edges: [] }, /hrany/],
    [{ type: "chamfer", distance: 1, edges: [3], kind: "twoDistances" }, /referenční plochu/],
    [{ type: "chamfer", distance: 1, edges: [], kind: "vertex" }, /vrcholy/],
    [{ type: "shell", thickness: 1, faces: [] }, /otevřít/],
    [{ type: "draft", angle: 3, faces: [], plane: "XY", offset: 0 }, /zkosit/],
    [{ type: "pushPull", faces: [], distance: 5 }, /plochy/],
    [{ type: "deleteFace", faces: [] }, /plochy/],
    [{ type: "offsetFace", faces: [], distance: 1 }, /plochy/],
    [{ type: "thicken", faces: [], thickness: 2, mode: "add" }, /plochy/],
    [{ type: "pattern", featureId: "", kind: "linear", count: 2 }, /opakovat/],
    [{ type: "mirror", plane: "YZ", offset: 0, keepOriginal: true, featureIds: [] }, /nevybrán žádný prvek/],
    [{ type: "combine", target: "", tool: "", op: "add", keepTool: false }, /nástrojové těleso/],
  ])("%o → chybí výběr", (f, re) => {
    expect(featureMissingInput(F(f))).toMatch(re);
  });

  it.each([
    { type: "fillet", radius: 2, edges: [0] },
    { type: "fillet", radius: 2, edges: "all" },
    { type: "fillet", radius: 2, edges: [], kind: "faceFace", faces: [1], faceRefs2: [FACE] },
    { type: "chamfer", distance: 1, edges: [3], kind: "twoDistances", faceRef: FACE },
    { type: "chamfer", distance: 1, edges: [], kind: "vertex", vertices: [0] },
    { type: "shell", thickness: 1, faces: [4] },
    { type: "pattern", featureId: "a", kind: "linear", count: 2 },
    { type: "mirror", plane: "YZ", offset: 0, keepOriginal: true },
    { type: "box", size: [1, 1, 1], position: [0, 0, 0] },
  ])("%o → výběr je (nebo není povinný)", (f) => {
    expect(featureMissingInput(F(f))).toBeNull();
  });

  it("text hlášky při OK nese, co doplnit", () => {
    expect(missingInputOkText("Vyberte hrany v modelu.")).toMatch(/^Nejdřív doplňte výběr: Vyberte hrany v modelu\. OK/);
  });
});

describe("automatické hlášení z GUI: chybějící výběr uživatele není chyba MNCADu", () => {
  const doc = (edges: number[]): CadDoc => ({
    ...emptyDoc("Deska"),
    features: [
      { id: "a", name: "Kvádr", type: "box", size: [60, 40, 20], position: [0, 0, 0] },
      { id: "b", name: "Zaoblení 1", type: "fillet", radius: 2, edges },
    ] as unknown as Feature[],
  });
  const res = { status: [{ id: "a", ok: true }, { id: "b", ok: false, error: "Vyberte hrany v modelu." }] } as unknown as Pick<BuildResult, "status" | "metrics">;

  it("zaoblení bez hran (rozepsaný formulář) → žádné hlášení", () => {
    expect(guiBuildReport(doc([]), res, new Set(), "t")).toBeNull();
  });
  it("zaoblení s vybranou hranou, která se nepostavila → dál ✗ feature.failed (skutečná chyba se hlásí)", () => {
    const g = guiBuildReport(doc([5]), res, new Set(), "t");
    expect(g?.report.entries.map((e) => e.code)).toEqual(["feature.failed"]);
  });
});
