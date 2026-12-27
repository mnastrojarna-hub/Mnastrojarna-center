/**
 * Vlna 24, stopa f (přesná platnost): Q-B06 – přesná kontrola po tělesech s limitem na těleso, čísla vadných ploch a hran,
 * přeskočená kontrola = „PŘESNĚ NEOVĚŘENO“ (ℹ, ne ✓); Q-B01 / Q-X1 – skořepina s neplatným výsledkem se odmítne s vysvětlením
 * a těleso zůstane v posledním platném stavu.
 */
import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import { placed } from "../asm-kernel";
import opencascade from "replicad-opencascadejs";
import { buildDoc } from "../build";
import { exactCheck, exactCheckBySolid } from "../check";
import { booleanOnce } from "../fastbool";
import { exportCheck } from "../agent-out";
import { validityText } from "../validity";
import type { CadDoc } from "../types";
import "../ext/index";
import "../feat/index";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 60_000);

/**
 * neutrální hřídel (rotace) s drážkou s půlkruhovými konci – sjednocení ploch se spojováním B-spline hran dá přesně neplatné
 * plochy (vlna 24 kolo 3, Q-B03: aplikace už takový výsledek nevydá – přesně neplatný tvar pro test se tu skládá ručně)
 */
const keyedShaft = () => {
  const rev = r.draw([-80, 0]).lineTo([-80, 10]).lineTo([-50, 10]).lineTo([-50, 12]).lineTo([50, 12]).lineTo([50, 10]).lineTo([80, 10]).lineTo([80, 0]).close().sketchOnPlane("XY").revolve([1, 0, 0]) as r.Shape3D;
  const cut = booleanOnce("Cut", rev, [r.drawRoundedRectangle(30, 8, 4).sketchOnPlane("XY", 8).extrude(4) as r.Shape3D]);
  const oc = r.getOC() as unknown as { ShapeUpgrade_UnifySameDomain: new (s: unknown, e: boolean, f: boolean, c: boolean) => { SetAngularTolerance(t: number): void; Build(): void; Shape(): unknown } };
  const u = new oc.ShapeUpgrade_UnifySameDomain(cut.wrapped, true, true, true);
  u.SetAngularTolerance(0.001);
  u.Build();
  return r.cast(u.Shape() as never) as unknown as r.Shape3D;
};

describe("Q-B06: přesná kontrola po tělesech", () => {
  it("čísla vadných ploch v číslování celého tvaru; přeskočené těleso = neověřeno (null), ne platné", () => {
    const shaft = keyedShaft();
    const one = exactCheck(shaft);
    expect(one.valid).toBe(false);
    expect(one.badFaceIds?.length).toBeGreaterThan(0);
    const box = r.makeBox([200, 0, 0], [220, 20, 20]) as r.Shape3D;
    const both = r.makeCompound([box, shaft]) as unknown as r.Shape3D;
    const all = exactCheckBySolid(both, 400);
    expect(all.valid).toBe(false);
    expect(all.checked).toBe(2);
    // hřídel je ve složeném tvaru za kvádrem (6 ploch) → čísla vadných ploch posunutá o 6
    expect(all.badFaceIds).toEqual(one.badFaceIds!.map((i) => i + 6));
    // kvádr zkontrolován (platný), hřídel nad limit na těleso → výsledek neověřený, ne platný
    const part = exactCheckBySolid(both, 8);
    expect(part).toMatchObject({ valid: null, checked: 1, skipped: 1 });
    const ok = exactCheckBySolid(r.makeCompound([r.makeBox([200, 0, 0], [220, 20, 20]) as r.Shape3D, r.makeBox([0, 0, 0], [5, 5, 5]) as r.Shape3D]) as unknown as r.Shape3D, 400);
    expect(ok).toMatchObject({ valid: true, checked: 2, skipped: 0 });
  });
  it("opakovaný díl v jiné poloze se neprověřuje znovu, počítá se ale mezi zkontrolované", () => {
    const pin = r.makeCylinder(5, 20) as unknown as r.Shape3D;
    const at = (x: number) => placed(pin, { position: [x, 0, 0], rotation: [0, 0, 30] });
    const oc = r.getOC() as unknown as { BRepCheck_Analyzer: new (...a: unknown[]) => object };
    const Orig = oc.BRepCheck_Analyzer;
    let runs = 0;
    oc.BRepCheck_Analyzer = new Proxy(Orig, {
      construct: (t, a) => {
        runs++;
        return Reflect.construct(t, a) as object;
      },
    });
    try {
      const x = exactCheckBySolid(r.makeCompound([at(0), at(50), at(100)]) as unknown as r.Shape3D, 400);
      expect(x).toMatchObject({ valid: true, checked: 3, skipped: 0, faces: 9 });
      expect(runs).toBe(1);
    } finally {
      oc.BRepCheck_Analyzer = Orig;
    }
  });
  it("souhrn exportu: přesná kontrola přeskočená = ℹ „PŘESNĚ NEOVĚŘENO“, ne ✓; vadný soubor nese čísla ploch", () => {
    const box: [[number, number, number], [number, number, number]] = [[0, 0, 0], [10, 10, 10]];
    const skipped = exportCheck({ solids: 3, volume: 1000, bbox: box, valid: true }, { solids: 3, volume: 1000, bbox: box, valid: true, validExact: null, faces: 1240, exactChecked: 2, exactSkipped: 1 }, "STEP");
    expect(skipped.level).toBe("note");
    expect(skipped.line).toMatch(/^ℹ .*PŘESNĚ NEOVĚŘENO .*zkontrolováno 2 těles bez vady, přeskočeno 1 \(nad 400 ploch na těleso\)/);
    expect(skipped.line).not.toMatch(/věrná kopie|^✓/);
    const bad = exportCheck({ solids: 1, volume: 1000, bbox: box, valid: true, validExact: true }, { solids: 1, volume: 1000, bbox: box, valid: true, validExact: false, faces: 25, badFaces: 2, badFaceIds: [4, 8], badEdgeIds: [12] }, "STEP");
    expect(bad.code).toBe("out.reload-invalid");
    expect(bad.line).toMatch(/\[v souboru: plochy F4, F8 · hrany E12\]/);
  });
  it("text přesné kontroly: neplatné s čísly, po tělesech přeskočeno = PŘESNĚ NEOVĚŘENO", () => {
    expect(validityText({ method: "exact", valid: false, faces: 25, solids: 1, badFaces: 3, ms: 5, badFaceIds: [4, 5, 8] })).toMatch(/NEPLATNÉ: 3 z 25 .*\[plochy F4, F5, F8\]/);
    expect(validityText({ method: "none", valid: null, faces: 1240, solids: 4, badFaces: 0, ms: 5, why: "faces", checked: 3, skipped: 1 }, true, 400)).toMatch(/^PŘESNĚ NEOVĚŘENO – .*zkontrolováno 3 těles bez vady, přeskočeno 1 \(nad 400 ploch/);
  });
});

describe("Q-B01 / Q-X1: skořepina na tělese s úkosem", () => {
  const doc = (): CadDoc => JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../../testdata/qa1/reprodukce/QA_B01_SKOREPINA_UKOS2_T5_NEPLATNA.mncad"), "utf8"));
  it("neplatný výsledek skořepiny = prvek odmítnut s vysvětlením (ne obecná hláška o tečnosti), těleso zůstává platné", async () => {
    const res = await buildDoc(doc());
    const st = res.status[res.status.length - 1];
    expect(st.ok).toBe(false);
    expect(st.error).toMatch(/Skořepina tloušťky 5 mm by dala neplatné těleso .*prvek odmítnut, těleso zůstává v posledním platném stavu/);
    expect(st.error).not.toMatch(/profil nesmí být tečný/);
    expect(res.metrics?.valid).toBe(true);
  }, 120_000);
  it("bez úkosu skořepina projde (odmítnutí se týká jen neplatného výsledku)", async () => {
    const d = doc();
    const ex = d.features.find((f) => f.type === "extrude") as { draftAngle?: number };
    ex.draftAngle = 0;
    const res = await buildDoc(d);
    expect(res.status.every((s) => s.ok)).toBe(true);
    expect(res.metrics?.valid).toBe(true);
  }, 120_000);
});

describe("QA2-03 / QA2-04: plný anuloid z jedné uzavřené plochy", () => {
  const load = (f: string): CadDoc => JSON.parse(fs.readFileSync(path.resolve(__dirname, `../../../testdata/qa2/${f}.mncad`), "utf8"));
  const torus = (r1: number, r2: number) => 2 * Math.PI ** 2 * r1 * r2 * r2;
  it("Uzavřít do tělesa přijme jedinou uzavřenou plochu (počet ploch nerozhoduje); prvek těleso mění", async () => {
    const res = await buildDoc(load("QA-FULL-05_PLOCHY"));
    expect(res.status.every((s) => s.ok && !s.warning)).toBe(true);
    expect(res.metrics?.solids).toBe(1);
    expect(res.metrics?.volume).toBeCloseTo(torus(30, 8), 0);
  }, 120_000);
  it("Zesílit uzavřenou plochu: proti normále = stěna dovnitř, po normále = ven; těleso platné", async () => {
    const d = load("ANULOID_ZESILENI_CHYBA");
    const res = await buildDoc(d);
    expect(res.status.every((s) => s.ok)).toBe(true);
    expect(res.metrics?.valid).toBe(true);
    expect(res.metrics?.volume).toBeCloseTo(torus(30, 8) - torus(30, 7.5), 0);
    const th = d.features.find((f) => f.type === "ext" && f.ext === "surf.thicken") as { data: Record<string, unknown> };
    th.data = { ...th.data, side: "normal", thickness: 2 };
    const out = await buildDoc(d);
    expect(out.status.every((s) => s.ok)).toBe(true);
    expect(out.metrics?.volume).toBeCloseTo(torus(30, 10) - torus(30, 8), 0);
  }, 120_000);
});
