import { describe, expect, it } from "vitest";
import { coolingMissesPart, defaultCooling } from "./mold";
import type { Vec3 } from "./types";

describe("NFC-01 chlazení do dílu – kanály celé mimo díl se neohlásí jako vyvrtané", () => {
  const bbox: [Vec3, Vec3] = [[0, 0, 0], [100, 60, 10]];
  it("osa pod spodní plochou o víc než poloměr → mimo díl", () => {
    expect(coolingMissesPart({ ...defaultCooling(bbox), diameter: 6, depth: 5, rows: 2, overhang: 10 })).toBe(true);
    expect(coolingMissesPart({ ...defaultCooling(bbox), diameter: 6, depth: 3, rows: 2, overhang: 10 })).toBe(true);
  });
  it("poloměr sahá nad spodní plochu → kanál díl protne", () => {
    expect(coolingMissesPart({ ...defaultCooling(bbox), diameter: 12, depth: 5, rows: 2, overhang: 10 })).toBe(false);
  });
});
