import { describe, expect, it } from "vitest";
import * as r from "replicad";
import { buildDoc } from "../build";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { refinePcurves } from "../formats/step-pcurves";
import { realKernel, runReal } from "../w26drobnosti/real-run";

/** Lopatka o chlup širší než plošina: šablonovaný profil protne její rovinný bok v trojúhelníčku 0,2 × 0,8 mm (vlastní tvar). */
const BLADE = [-21, -9, -18, -3, -13, 4, -5, 9.5, 4, 12.8, 12.5, 13.7, 19, 13.4, 21.3, 13.2, 22, 11.8, 20, 11.7, 14, 11, 6, 8.6, -2.5, 4.3, -10, -1.7, -16, -7.8, -19.8, -11.9, -21.6, -12.55];
const up = BLADE.map((v) => Math.round(v * 1010) / 1000);

describe("MO28-18: STEP – hrana hladké plochy s rovinou", () => {
  it("průsečnice s mezerou se zpřesní, i když rovina nemá vlastní zápis křivky; plochy projdou přesnou kontrolou", async () => {
    await realKernel();
    const ws = new MemoryWorkspace();
    await runReal([`nový díl "L"`, `kvádr 56 25 5 v 0 0 400`, `skica XY odsazení 403,5: spline ${BLADE.join(" ")} uzavřít`, `skica XY odsazení 480: spline ${up.join(" ")} uzavřít`, `šablonovat "Skica 1" "Skica 2"`].join("\n"), {}, ws);
    const body = (await buildDoc(ws.listDocs().find((x) => x.doc.name === "L")!.doc)).body!;
    const fine = refinePcurves(body)!;
    expect(fine.failed).toBe(0);
    expect(fine.curves3d).toBeGreaterThan(0);
    const oc = r.getOC() as unknown as { BRepCheck_Analyzer: new (...a: unknown[]) => { IsValid(): boolean } };
    expect((fine.shape as r.Shape3D).faces.every((f) => new oc.BRepCheck_Analyzer(f.wrapped, true, false, true).IsValid())).toBe(true);
  }, 120_000);
});
