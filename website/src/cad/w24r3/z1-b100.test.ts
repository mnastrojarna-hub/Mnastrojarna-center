/**
 * Vlna 24, kolo 3, stopa z1 – QA3-B100: změna jedné souřadnice komponenty se Šroubem v panelu polohy řídí stupeň volnosti
 * šroubu: natočení Rz 90° dopočte posuv 2 mm (stoupání 8), posuv Z 4 mm dopočte natočení 180° – bez konfliktu a beze změny
 * zadané hodnoty (dřív konflikt 2 mm a „Přepočítat“ změnil 90° na 89,985°).
 */
import { describe, expect, it } from "vitest";
import { screwDriveEdit } from "../asm-screw-drive";
import type { FaceGeo, GeoProvider } from "../mates";
import { initMate, poseOf } from "../mates-kin";
import { kinCtx } from "../mates";
import { solveStatic } from "../mates-static";
import { emptyDoc, type CadDoc, type Mate, type Placement } from "../types";

const geoOf: Record<string, FaceGeo> = {
  base: { kind: "cylinder", origin: [20, 40, 0], normal: [0, 0, 1], radius: 5 },
  pin: { kind: "cylinder", origin: [0, 0, 0], normal: [0, 0, 1], radius: 5 },
};
const geo: GeoProvider = (r) => geoOf[r.compId] ?? null;
const pl = (position: [number, number, number], rotation: [number, number, number] = [0, 0, 0]): Placement => ({ position, rotation });

function asm(pin: Placement): CadDoc {
  const part = { ...emptyDoc("Díl"), features: [] };
  const comps = [
    { id: "base", name: "Základna", source: { kind: "part", doc: part }, placement: pl([0, 0, 0]), fixed: true },
    { id: "pin", name: "Čep", source: { kind: "part", doc: part }, placement: pin },
  ];
  const m0: Mate = { id: "m1", type: "screw", a: { compId: "pin", face: 0 }, b: { compId: "base", face: 0 }, value: 8 };
  const poses = new Map(comps.map((c) => [c.id, poseOf(c.placement)]));
  const m = initMate(m0, kinCtx(poses, geo));
  return { ...emptyDoc("Sestava"), kind: "assembly", components: comps, mates: [m] } as unknown as CadDoc;
}

describe("QA3-B100: Šroub řízený jednou souřadnicí panelu", () => {
  it("Rz 0 → 90° dopočte posuv podél osy o stoupání × 90/360 = 2 mm; zadaný úhel zůstane přesně 90°", () => {
    const d = asm(pl([20, 40, 0]));
    const before = pl([20, 40, 0]);
    const out = screwDriveEdit(d, geo, "pin", before, pl([20, 40, 0], [0, 0, 90]))!;
    expect(out).not.toBeNull();
    expect(out.rotation[2]).toBeCloseTo(90, 9);
    expect(Math.abs(out.position[2])).toBeCloseTo(2, 9);
    expect(out.position[0]).toBeCloseTo(20, 9);
    // takto dopočtená poloha je pro řešič vazeb bez konfliktu, s čepem jako kotvou (panel) se nic nepohne
    const fixedDoc = { ...d, components: d.components!.map((c) => (c.id === "pin" ? { ...c, placement: out } : c)) } as CadDoc;
    const r = solveStatic(fixedDoc, geo, "pin", { equilibrium: false });
    expect(r.conflict).toBeFalsy();
    // pak jen Z (posuv) na dvojnásobek → natočení 180°
    const z = out.position[2] * 2;
    const out2 = screwDriveEdit(fixedDoc, geo, "pin", out, pl([out.position[0], out.position[1], z], out.rotation))!;
    expect(out2).not.toBeNull();
    expect(out2.position[2]).toBeCloseTo(z, 9);
    expect(Math.abs(Math.abs(out2.rotation[2]) - 180)).toBeLessThan(1e-6);
    const d2 = { ...d, components: d.components!.map((c) => (c.id === "pin" ? { ...c, placement: out2 } : c)) } as CadDoc;
    expect(solveStatic(d2, geo, "pin", { equilibrium: false }).conflict).toBeFalsy();
  });
  it("změna mimo stupeň volnosti šroubu (posuv napříč osou, natočení kolem X) → null (platí dosavadní přepočet)", () => {
    const d = asm(pl([20, 40, 0]));
    expect(screwDriveEdit(d, geo, "pin", pl([20, 40, 0]), pl([25, 40, 0]))).toBeNull();
    expect(screwDriveEdit(d, geo, "pin", pl([20, 40, 0]), pl([20, 40, 0], [30, 0, 0]))).toBeNull();
    expect(screwDriveEdit(d, geo, "base", pl([0, 0, 0]), pl([0, 0, 0]))).toBeNull();
  });
});
