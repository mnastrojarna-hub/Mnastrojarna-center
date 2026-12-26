import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildShape } from "../build";
import { emptyDoc, type CadDoc, type Feature } from "../types";
import "./index";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 60_000);

const block: Feature = { id: "b", name: "Kvádr", type: "box", size: [40, 60, 20], position: [0, 0, 0], centered: false, mode: "new" } as Feature;
const spring = (data: Record<string, unknown>): Feature => ({ id: "s", name: "Pružina", type: "ext", ext: "spring.compression", data: { d: 2, De: 16, L0: 30, n: 6, ends: "ground", material: "SH", at: [0, 0, 0], axis: "Z", mode: "new", ...data } }) as unknown as Feature;
const doc = (...f: Feature[]): CadDoc => ({ ...emptyDoc("Díl"), features: f });
const springBox = async (d: CadDoc) => {
  const res = await buildShape(d);
  expect(res.status.filter((s) => !s.ok)).toEqual([]);
  return res.body!.boundingBox.bounds.flat().map((v) => Math.round(v * 100) / 100);
};

describe("QA3-U11 – pružina na čele a v ose odkazem", () => {
  it("obrácená osa (axisFlip) = opačný směr; poloha odkazem = souřadnice", async () => {
    const down = await springBox(doc(spring({ at: [10, 20, 30], axis: [0, 0, -1] })));
    const flipped = await springBox(doc(spring({ atRef: { kind: "xyz", p: [10, 20, 30] }, axis: "Z", axisFlip: true })));
    expect(flipped).toEqual(down);
    expect(down[5]).toBeCloseTo(30, 1);
    expect(down[2]).toBeCloseTo(0, 1);
  });
  it("osa kolmo na čelo (normála horní plochy kvádru) a začátek na ploše", async () => {
    // horní plocha kvádru z = 20 – index plochy z jádra (normála +Z)
    const b = await buildShape(doc(block));
    const top = b.body!.faces.findIndex((f) => f.geomType === "PLANE" && Math.abs(f.normalAt(f.center).z - 1) < 1e-9);
    expect(top).toBeGreaterThanOrEqual(0);
    const bb = await springBox(doc(block, spring({ atRef: { kind: "xyz", p: [20, 30, 20] }, axis: { kind: "faceNormal", ref: { kind: "face", index: top } }, mode: "add" })));
    expect(bb[2]).toBeCloseTo(0, 1); // celý díl (kvádr + pružina)
    expect(bb[5]).toBeCloseTo(50, 1); // pružina 30 mm nad čelem z = 20
  });
});
