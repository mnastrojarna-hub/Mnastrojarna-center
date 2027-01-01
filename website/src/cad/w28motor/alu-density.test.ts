import { expect, it } from "vitest";
import { pieceMass } from "../mass-model";
import { designationNote, designationPatch } from "../material-designation";
import { materialOf } from "../draft/w27vykres2d/plate-mass";
import { mechOf } from "../w28pevnost/material";

it("MO28-84: hliníkové slitiny mají hustotu podle značky, druh zůstává hliník", () => {
  const kg = (materialName: string) => pieceMass({ ...designationPatch(materialName), materialName }, 1e6);
  for (const [m, rho] of [["EN AW-7075", 2.81], ["EN AW-7075 T651", 2.81], ["EN AW-2024 T3", 2.78], ["3.4365", 2.81], ["EN AW-5083", 2.66], ["EN AW-5754 H22", 2.67], ["EN AC-42100", 2.68], ["EN AW-6082 T6", 2.7], ["EN AW-6060", 2.7], ["EN AW-1050", 2.7]] as const) {
    expect(designationPatch(m).material, m).toBe("hlinik");
    expect(kg(m), m).toBeCloseTo(rho, 9);
    expect(materialOf(m)?.density, m).toBe(rho);
    expect(mechOf({ materialName: m })?.rho, m).toBeCloseTo(rho * 1000, 6);
  }
  expect(pieceMass({ material: "hlinik" }, 1e6)).toBeCloseTo(2.7, 9);
  // jiný druh zvolený výslovně, vlastní hustota a oceli se nemění
  expect(pieceMass({ material: "nerez", materialName: "EN AW-7075" }, 1e6)).toBeCloseTo(7.95, 9);
  expect(pieceMass({ material: "hlinik", materialName: "EN AW-7075", density: 2.8 }, 1e6)).toBeCloseTo(2.8, 9);
  expect(designationNote("EN AW-7075", "hlinik")?.args.join(" ")).toContain("2.81");
});
