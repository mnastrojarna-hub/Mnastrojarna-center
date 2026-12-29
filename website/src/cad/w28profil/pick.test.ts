import { beforeAll, describe, expect, it } from "vitest";
import "../ext";
import { newExtFeature, newFeature } from "../defaults";
import { emptyDoc, type CadDoc, type Feature, type SketchEntity } from "../types";
import { featureMissingInput } from "../w25gui216/missing-input";
import type { SketchF } from "./chosen";
import { openProfiles, surfaceOf } from "./open-profiles";
import { asSurface, chainOf, clickPick, patchPicks, picksOf, sketchChoices, sketchRoles, withPick } from "./pick";
import { repairProfile } from "./profile-spots";

const L = (id: string, a: [number, number], b: [number, number]): SketchEntity => ({ id, type: "line", a, b });
/** obdélník 40 × 20 s mezerou 0,004 mm v rohu a samostatná čára vedle */
const rect: SketchEntity[] = [L("e1", [0, 0], [40, 0]), L("e2", [40, 0], [40, 20]), L("e3", [40, 20], [0, 20]), L("e4", [0, 20], [0, 0.004])];
const sk = (id: string, entities: SketchEntity[]): SketchF => ({ id, name: id, type: "sketch", plane: { kind: "XY", offset: 0 } as never, entities });
const docOf = (...features: Feature[]): CadDoc => ({ ...emptyDoc(), features });
const base = docOf(sk("s1", [...rect, L("e5", [60, 0], [60, 30])]), sk("s2", [L("d1", [0, 0], [0, 50])]));

describe("OP28: co prvek bere z náčrtu", () => {
  it("bez předvýběru zůstane prvek prázdný a čeká na výběr, nic se nevysune samo", () => {
    for (const type of ["extrude", "revolve", "loft", "rib", "sweep"] as const) {
      const f = withPick(newFeature(base, type), null);
      expect(sketchRoles(f).flatMap((r) => picksOf(f, r.id)), type).toEqual([]);
      expect(featureMissingInput(f), type).toMatch(/^Vyberte/);
    }
    const s = withPick(newExtFeature(base, "surf.extrude"), null);
    expect(featureMissingInput(s)).toMatch(/^Vyberte/);
  });
  it("předem vybrané křivky přejdou do operace; u tažení do profilu, dráha čeká", () => {
    const pick = { sketchId: "s1", curves: ["e1", "e2"] };
    expect(withPick(newFeature(base, "extrude"), pick)).toMatchObject({ sketchId: "s1", curves: ["e1", "e2"] });
    const w = withPick(newFeature(base, "sweep"), pick);
    expect(w).toMatchObject({ profileId: "s1", pathId: "", curves: ["e1", "e2"] });
    expect(featureMissingInput(w)).toContain("dráhou");
    expect(withPick(newExtFeature(base, "surf.sweep"), pick)).toMatchObject({ data: { profileId: "s1", pathId: "", curves: ["e1", "e2"] } });
    expect(withPick(newFeature(base, "rib"), pick)).not.toHaveProperty("curves");
  });
  it("klepnutí: celá skica, přidat, odebrat, navazující; poslední odebraná křivka = nic nevybráno", () => {
    const f = withPick(newFeature(base, "extrude"), null);
    const role = sketchRoles(f)[0];
    const hit = (entity: string) => ({ sketch: base.features[0] as SketchF, entity });
    expect(clickPick(role, [], hit("e1"), "whole")).toEqual([{ sketchId: "s1" }]);
    const one = clickPick(role, [{ sketchId: "s1" }], hit("e1"), "curves");
    expect(one).toEqual([{ sketchId: "s1", curves: ["e1"] }]);
    expect(clickPick(role, one, hit("e1"), "curves")).toEqual([]);
    expect(clickPick(role, one, hit("e2"), "curves", true)[0].curves!.sort()).toEqual(["e1", "e2", "e3", "e4"]);
    expect(chainOf((base.features[0] as SketchF).entities, "e5")).toEqual(["e5"]);
    // zpět na celá skica: staré křivky z prvku zmizí
    const g = { ...f, ...patchPicks(f, "profile", one) } as Feature;
    expect({ ...g, ...patchPicks(g, "profile", [{ sketchId: "s1" }]) }).toMatchObject({ sketchId: "s1", curves: undefined });
  });
  it("seznam skic: jen před prvkem a nepoužité, vybraná v něm zůstane; „všechny“ ukáže i použité", () => {
    const e1 = { ...newFeature(base, "extrude"), id: "x1", sketchId: "s1" } as Feature;
    const e2 = withPick({ ...newFeature(base, "extrude"), id: "x2" } as Feature, null);
    const fs = [...base.features, e1, e2, sk("s3", rect)];
    expect(sketchChoices(fs, e2, false).map((x) => x.id)).toEqual(["s2"]);
    expect(sketchChoices(fs, e1, false).map((x) => x.id)).toEqual(["s1", "s2"]);
    expect(sketchChoices(fs, e2, true).map((x) => x.id)).toEqual(["s1", "s2"]);
  });
  it("neuzavřené místo se hlásí jen z vybraných křivek a jen tam, kde má vzniknout těleso", () => {
    const f = withPick(newFeature(base, "extrude"), { sketchId: "s1", curves: ["e1", "e2", "e3", "e4"] });
    const o = openProfiles(base, f);
    expect(o).toHaveLength(1);
    expect(o[0].spots).toHaveLength(1);
    expect(o[0].spots[0].fix?.kind).toBe("join");
    expect(openProfiles(base, { ...f, thin: { side: "one", t1: 2 } } as Feature)).toEqual([]);
    expect(asSurface(f)).toMatchObject({ ext: "surf.extrude", data: { sketchId: "s1", curves: ["e1", "e2", "e3", "e4"], distance: 20 } });
  });
});

describe("OP28: stavba z vybraných křivek", () => {
  let build: (d: CadDoc) => Promise<{ status: { id: string; ok: boolean; error?: string }[]; volume: number; faces: number }>;
  beforeAll(async () => {
    const run = await (await import("../w26vykres/testkit")).testKit();
    build = async (d) => {
      const r = await run.kernel.build(d);
      return { status: r.status, volume: r.metrics?.volume ?? 0, faces: r.metrics?.faces ?? 0 };
    };
  }, 120_000);
  const curves = ["e1", "e2", "e3", "e4"];
  it("dopojený obdélník dá přesný kvádr, samostatná čára vedle nevadí", async () => {
    const s = base.features[0] as SketchF;
    const r = repairProfile({ entities: s.entities }, { curves });
    expect(r.left).toBe(0);
    const f = withPick(newFeature(base, "extrude"), { sketchId: "s1", curves: r.curves });
    const out = await build(docOf({ ...s, entities: r.entities }, f));
    expect(out.status.find((x) => x.id === f.id)).toMatchObject({ ok: true });
    expect(out.volume).toBeCloseTo(40 * 20 * 20, 3);
  }, 60_000);
  it("bez opravy vzniknou plochy: neuzavřený obrys i čára vedle", async () => {
    const f = surfaceOf(base, withPick(newFeature(base, "extrude"), { sketchId: "s1" }))!;
    const out = await build(docOf(...base.features, f));
    expect(out.status.find((x) => x.id === f.id)).toMatchObject({ ok: true });
    expect(out.faces).toBe(5);
  }, 60_000);
});
