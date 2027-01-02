import { expect, it } from "vitest";
import { aluDensity } from "./alu-density";
import { materialClass } from "../agent-strict";
import { gradeDensity, pieceMass } from "../mass-model";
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

it("letecké slitiny mají svou hustotu (kolo podvozku z EN AW-2014)", () => {
    for (const [n, d] of [["EN AW-2014", 2.8], ["EN AW-2014-T6", 2.8], ["AlCu4SiMg", 2.8], ["EN AW-2219", 2.84], ["2117-T4", 2.75], ["EN AW-2618A", 2.76], ["EN AW-2124", 2.78], ["2524-T3", 2.78], ["EN AW-7050-T7451", 2.83], ["EN AW-7150", 2.82], ["EN AW-7178", 2.83], ["EN AW-7475", 2.81]] as const) expect(aluDensity(n), n).toBe(d);
  });

it("podvozek letadla: vysokopevné a vytvrditelné oceli a hliníkový bronz program zná i s hustotou", () => {
  const rho = (n: string) => [materialClass(n), gradeDensity(materialClass(n) ?? undefined, n)];
  for (const n of ["300M", "4340", "AISI 4340", "SAE 4130", "4330V"]) expect(rho(n), n).toEqual(["ocel", 7.85]);
  for (const n of ["15-5PH", "17-4PH", "PH13-8Mo", "1.4545", "1.4542", "1.4462"]) expect(rho(n), n).toEqual(["nerez", 7.8]);
  for (const n of ["1.4021", "1.4104", "X20Cr13"]) expect(rho(n)[1], n).toBe(n.startsWith("X") ? 7.85 : 7.7);
  for (const n of ["CuAl10Ni5Fe4", "CuAl10Fe5Ni5", "CW307G", "2.0966"]) expect(rho(n), n).toEqual(["bronz", 7.6]);
  // těsnění tlumiče a drát pružiny zámku (LT28-19)
  for (const n of ["PUR", "TPU", "PUR 95A", "polyuretan", "PU"]) expect(materialClass(n), n).toBe("pryz");
  for (const n of ["DH", "SH", "SM"]) expect(materialClass(n), n).toBe("ocel");
  for (const n of ["PUR pěna", "S", "D"]) expect(materialClass(n), n).not.toBe("pryz");
  // austenitické nerezy, cínový bronz a čtyřciferná čísla mimo známé řady zůstávají, jak byly
  for (const n of ["1.4301", "1.4404"]) expect(rho(n), n).toEqual(["nerez", 7.95]);
  expect(rho("CuSn8")).toEqual(["bronz", 8.8]);
  for (const n of ["4200", "300", "300MX"]) expect(materialClass(n), n).toBeNull();
});
