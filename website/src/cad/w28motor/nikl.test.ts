import { expect, it } from "vitest";
import { massKg, materialDensity } from "@/lib/mesh-metrics";
import { densityInfo } from "../mass-model";

it("niklové slitiny podle přesného označení mají hustotu z datového listu; příbuzné slitiny zůstanou neznámé", () => {
  const rho = (materialName: string) => densityInfo({ materialName });
  for (const m of ["Inconel 718", "IN718", "2.4668", "NiCr19Fe19Nb5Mo3"]) expect(rho(m).value, m).toBe(8.19);
  for (const m of ["Inconel 625", "IN 625", "2.4856", "NiCr22Mo9Nb"]) expect(rho(m).value, m).toBe(8.44);
  for (const m of ["Hastelloy X", "Inconel 713", "718", "625"]) expect([8.19, 8.44], m).not.toContain(rho(m).value);
  // kostka 100 mm
  expect(massKg(1e6, materialDensity("in718"))).toBeCloseTo(8.19, 6);
});
