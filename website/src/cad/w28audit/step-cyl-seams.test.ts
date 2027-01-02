/** KT28-24: průsečnice tečná ke švu válce – STEP musí po načtení projít přesnou kontrolou. */
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import { exactCheck, solidsVolume } from "../check";
import { writeStepFile } from "../formats/export";
import { realKernel } from "../w26drobnosti/real-run";
import { reseamCylinders } from "./step-cyl-seams";

beforeAll(() => realKernel());

/** blok s válci [průměr, délka, x, y, z, osa] */
function block(holes: number[][], size = [120, 100, 90]): r.Shape3D {
  let s = r.makeBox([0, 0, 0], size as [number, number, number]) as unknown as r.Shape3D;
  for (const [d, len, x, y, z, ax] of holes) s = s.cut(r.makeCylinder(d / 2, len, [x, y, z], [0, 1, 2].map((q) => (q === ax ? 1 : 0)) as [number, number, number]) as never) as never;
  return s;
}

describe("šev válce mimo tečnou průsečnici", () => {
  const cases: [string, number[][]][] = [
    ["osa díry v kraji jiné díry", [[16, 300, 54.5, 42.5, -50, 2], [16, 300, -50, 50.5, 50.5, 0]]],
    ["stěna díry v ose jiné díry", [[24, 70, 62.5, 41, -4, 2], [14, 60, 50.5, -4, 43.5, 1]]],
    ["dvě díry se na švu dotýkají v bodě", [[16, 60, 57, 49.5, -4, 2], [6, 70, 62, -4, 45.5, 1]]],
    ["malá díra v kraji velké", [[30, 60, 56.5, 45, -4, 2], [6, 300, -50, 42, 47.5, 0]]],
  ];
  for (const [name, holes] of cases)
    it(name, async () => {
      const body = block(holes);
      expect(exactCheck(body).valid).toBe(true);
      const moved = reseamCylinders(body)!;
      expect(moved).not.toBeNull();
      expect(moved.faces).toHaveLength(body.faces.length);
      const back = await r.importSTEP(new Blob([writeStepFile(body) as BlobPart]));
      expect(exactCheck(back).valid).toBe(true);
      expect(Math.abs(solidsVolume(back) / solidsVolume(body) - 1)).toBeLessThan(1e-6);
    }, 120_000);

  const big: [string, number[][]][] = [
    ["šev jen přes otvory", [[8, 287, 346, 68, -3, 2], [12, 160, 350, -1, 146, 1], [14, 443, -30, 94, 156, 0], [18, 154, 259, 44, 140, 0]]],
    ["volný bod dotyku v ploše", [[24, 437, -1, 50, 146, 0], [24, 487, -74, 58, 250, 0], [16, 211, 34, 38, 73, 2]]],
    ["volný bod a dotyk dvou otvorů", [[16, 169, 244, 56, 192, 0], [16, 83, 372, -1, 148, 1], [20, 266, 370, 38, -1, 2], [6, 253, 160, 46, 158, 0]]],
    ["malá díra v kraji dlouhé", [[12, 265, 44, 94, -1, 2], [12, 310, -1, 82, 116, 0], [8, 453, -1, 90, 200, 0]]],
  ];
  for (const [name, holes] of big)
    it(`velký blok: ${name}`, async () => {
      const body = block(holes, [412, 172, 283]);
      const back = await r.importSTEP(new Blob([writeStepFile(body) as BlobPart]));
      expect(exactCheck(back).valid).toBe(true);
      expect(Math.abs(solidsVolume(back) / solidsVolume(body) - 1)).toBeLessThan(1e-6);
    }, 120_000);

  it("bez tečného dotyku se šev nemění", () => {
    expect(reseamCylinders(block([[16, 300, 50, 42.5, -50, 2], [10, 300, -50, 44, 50.5, 0]]))).toBeNull();
  }, 60_000);
});
