import { describe, expect, it } from "vitest";
import { coolingCircuit, coolingMissesPart, coolingSpan, defaultCooling } from "./mold";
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

describe("U48 / NFC-01 kolo 2 – cíl kanálů (deska s dutinou) a náhled polohy", () => {
  const bbox: [Vec3, Vec3] = [[0, 0, 0], [100, 50, 10]];
  it("od horní plochy: hloubka 5, Ø6 → kanály uvnitř dílu Z 2…8", () => {
    const p = { ...defaultCooling(bbox), diameter: 6, depth: 5, rows: 2, overhang: 10, from: "top" as const };
    expect(coolingSpan(p)).toEqual({ lo: 2, hi: 8, partH: 10, fit: "inside" });
    expect(coolingMissesPart(p)).toBe(false);
    const c = coolingCircuit(p);
    const ch = c.features.find((f) => f.type === "cylinder")! as { position: Vec3 };
    expect(ch.position[2]).toBe(5);
  });
  it("od spodní plochy (výchozí): stejné zadání je mimo díl; velká hloubka shora prorazí dno", () => {
    const p = { ...defaultCooling(bbox), diameter: 6, depth: 5, rows: 2, overhang: 10 };
    expect(coolingSpan(p).fit).toBe("outside");
    expect(coolingCircuit(p).features.find((f) => f.type === "cylinder")! as unknown as { position: Vec3 }).toMatchObject({ position: [-10, 0, -5] });
    expect(coolingSpan({ ...p, from: "top", depth: 9 }).fit).toBe("partial");
    expect(coolingSpan({ ...p, from: "top", depth: 14 }).fit).toBe("outside");
  });
});
