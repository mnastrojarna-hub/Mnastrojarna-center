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
    // vrchol nového švu ležel podle hrubé p-křivky 1,6e-7 mm vedle zpřesněné hrany
    ["nový šev dělí společnou průsečnici", [[28, 324, -1, 98, 94, 0], [18, 303, -1, 74, 46, 0], [20, 137, -1, 70, 38, 0], [14, 250, 72, 84, 34, 2]]],
    ["nový šev přes šest okrajů", [[18, 166, 212, -1, 112, 1], [12, 461, -1, 48, 170, 0], [24, 249, 164, 36, 126, 0], [14, 186, 208, 42, -1, 2]]],
    ["nový šev dělí uzavřenou průsečnici", [[28, 290, 212, 36, -1, 2], [20, 302, 94, 52, -18, 2], [14, 249, -1, 42, 58, 0]]],
    ["hrana na švu patří dvěma plochám", [[20, 462, -1, 130, 20, 0], [28, 365, -1, 142, 38, 0], [20, 147, -1, 120, 234, 0], [16, 333, 106, 130, -1, 2], [16, 163, 70, 114, 108, 0]]],
    ["přesun švu soubor jen zhorší", [[8, 333, 50, 126, -1, 2], [8, 159, 386, -1, 214, 1], [20, 264, 240, 52, 68, 2], [12, 222, 386, 150, 112, 1], [14, 222, 247, 126, 36, 1], [28, 133, -1, 98, 196, 0], [8, 220, 240, 112, -1, 2], [20, 117, 244, -1, 134, 1]]],
    ["první poloha švu po načtení nevyhoví", [[16, 222, 344, 90, 96, 1], [8, 462, -1, 130, 100, 0], [28, 143, 168, 114, -1, 2], [16, 142, 44, 122, -1, 2]]],
  ];
  for (const [name, holes] of big)
    it(`velký blok: ${name}`, async () => {
      const body = block(holes, [412, 172, 283]);
      const back = await r.importSTEP(new Blob([writeStepFile(body) as BlobPart]));
      expect(exactCheck(back).valid).toBe(true);
      expect(Math.abs(solidsVolume(back) / solidsVolume(body) - 1)).toBeLessThan(1e-6);
    }, 120_000);

  // objem se tu neporovnává: u tohoto modelu ho jádro samo měří o 0,06 % vedle, soubor už ho má správně
  it("velký blok: plocha, kterou přesunout nejde, nezastaví ostatní", async () => {
    const body = block([[20, 462, 146, 104, 104, 0], [20, 222, 198, -1, 96, 1], [20, 333, 288, 28, 24, 2], [10, 115, 254, -1, 96, 1], [14, 333, 330, 90, -1, 2], [24, 333, 46, 86, 84, 2], [18, 462, -1, 92, 92, 0], [16, 342, -1, 18, 204, 0], [18, 333, 362, 138, 260, 2]], [412, 172, 283]);
    const log: string[] = [];
    expect(reseamCylinders(body, (m) => log.push(m))).not.toBeNull();
    expect(log.some((m) => /po přesunu švu neplatné/.test(m))).toBe(true);
    expect(exactCheck(await r.importSTEP(new Blob([writeStepFile(body) as BlobPart]))).valid).toBe(true);
  }, 120_000);

  it("bez tečného dotyku se šev nemění", () => {
    expect(reseamCylinders(block([[16, 300, 50, 42.5, -50, 2], [10, 300, -50, 44, 50.5, 0]]))).toBeNull();
  }, 60_000);
});
