/** KT28-24: průsečnice tečná ke švu válce – STEP musí po načtení projít přesnou kontrolou. */
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import { exactCheck, solidsVolume } from "../check";
import { writeStepFile } from "../formats/export";
import { realKernel } from "../w26drobnosti/real-run";
import { reseamCylinders } from "./step-cyl-seams";

beforeAll(() => realKernel());

/** blok 120 × 100 × 90 s válci [průměr, délka, x, y, z, osa] */
function block(holes: number[][]): r.Shape3D {
  let s = r.makeBox([0, 0, 0], [120, 100, 90]) as unknown as r.Shape3D;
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

  it("bez tečného dotyku se šev nemění", () => {
    expect(reseamCylinders(block([[16, 300, 50, 42.5, -50, 2], [10, 300, -50, 44, 50.5, 0]]))).toBeNull();
  }, 60_000);
});
