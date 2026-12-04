/**
 * Vlna 24, kolo 3, stopa z1 – Q-B03: drážka pro pero (s půlkruhovými konci) na hřídeli je přesně platná. Příčina: sjednocení
 * ploch po booleovské operaci spojovalo průsečnice válec × válec do jedné B-spline hrany s tolerancí 1e−7 při odchylce
 * ~5e−5 mm. Nově se u malého výsledku B-spline hrany ověří a při odchylce nad tolerancí se sjednotí bez spojování B-spline.
 */
import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildDoc } from "../build";
import { exactCheck } from "../check";
import { cutAll } from "../fastbool";
import type { CadDoc } from "../types";
import "../ext/index";
import "../feat/index";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({ locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"), print: () => undefined, printErr: () => undefined });
  r.setOC(oc as never);
}, 60_000);

const shaft = () => r.draw([-80, 0]).lineTo([-80, 10]).lineTo([-50, 10]).lineTo([-50, 12]).lineTo([50, 12]).lineTo([50, 10]).lineTo([80, 10]).lineTo([80, 0]).close().sketchOnPlane("XY").revolve([1, 0, 0]) as r.Shape3D;
const slot = () => r.drawRoundedRectangle(30, 8, 4).sketchOnPlane("XY", 8).extrude(4) as r.Shape3D;

describe("Q-B03: drážka pro pero na hřídeli", () => {
  it("odebrání drážky (booleovská operace aplikace se sjednocením ploch) = přesně platné těleso, objem beze změny", () => {
    const s = cutAll(shaft(), [slot()]);
    const x = exactCheck(s);
    expect(x.valid).toBe(true);
    expect(r.measureVolume(s)).toBeCloseTo(63231.716, 2);
    // plochy se dál sjednocují (válcové stěny drážky z kusů jsou jedna plocha)
    expect(s.faces.length).toBeLessThanOrEqual(12);
  });
  it("reprodukce QA_B03 (hřídel, závit, drážka 8 × 4, zaoblení 0,5): stavba přesně platná", async () => {
    const raw = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../../testdata/qa1/reprodukce/QA_B03_HRIDEL_DRAZKA8_H4_FILLET05_NEPLATNY.mncad"), "utf8"));
    const res = await buildDoc((raw.doc ?? raw) as CadDoc);
    expect(res.status.every((s) => s.ok)).toBe(true);
    const x = exactCheck(res.body as r.Shape3D);
    expect(x.badFaceIds ?? []).toEqual([]);
    expect(x.valid).toBe(true);
  }, 300_000);
});
