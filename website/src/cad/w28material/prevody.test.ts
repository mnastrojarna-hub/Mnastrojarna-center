import { expect, it } from "vitest";
import { convertHardness, hardnessRange } from "./hardness";
import { gradeOfRa, raOfGrade, ROUGHNESS_GRADES, umToUin } from "./roughness";

it("tvrdost: řádky tabulky, vložená hodnota a cesta tam a zpět", () => {
  expect(convertHardness("HRC", 45)).toEqual({ HRC: 45, Rm: 1420, HV: 440, HB: 418, HRA: 73 });
  expect(convertHardness("HB", 190)).toEqual({ HB: 190, Rm: 640, HV: 200, HRB: 92 });
  expect(convertHardness("HV", 380)?.HB).toBe(361); // mezi sousedy, ne 376 z chybného řádku zdroje
  expect(convertHardness("HV", 485)?.HB).toBeGreaterThan(455);
  expect(convertHardness("Rm", 1000)?.HV).toBe(311);
  for (let v = 80; v <= 650; v += 7) expect(Math.abs((convertHardness("Rm", convertHardness("HV", v)?.Rm as number)?.HV as number) - v), `HV ${v}`).toBeLessThanOrEqual(1);
});
it("tvrdost: Brinell drží 0,95 · HV a mimo tabulku se nic neodhaduje", () => {
  for (let v = 80; v <= 650; v += 10) expect(Math.abs((convertHardness("HV", v)?.HB as number) / (0.95 * v) - 1), `HV ${v}`).toBeLessThan(0.02);
  expect(convertHardness("HRC", 15)).toBeNull();
  expect(convertHardness("HRC", 70)).toBeNull();
  expect(convertHardness("HV", NaN)).toBeNull();
  expect(convertHardness("HV", 720)?.Rm).toBeUndefined();
  expect(hardnessRange("HRC")).toEqual([20, 68]);
});
it("drsnost: N ↔ Ra a palce", () => {
  expect(raOfGrade(7)).toBe(1.6);
  expect(gradeOfRa(1.6)).toEqual({ n: 7, exact: true });
  expect(gradeOfRa(2)).toEqual({ n: 7, exact: false });
  expect(gradeOfRa(0.01)).toBeUndefined();
  expect(gradeOfRa(80)).toBeUndefined();
  for (const g of ROUGHNESS_GRADES) expect(Math.abs(umToUin(g.ra) / g.uin - 1), `N${g.n}`).toBeLessThan(0.02);
});
