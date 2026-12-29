import { describe, expect, it } from "vitest";
import { buildPairMesh, type PairMesh, type RelM } from "../pair-mesh";
import { meshOverlap } from "../pair-overlap";

/** uzavřený prstenec (torus) se šroubovitě zvlněným průřezem – plocha volného tvaru */
function ring(R: number, r: number, nu: number, nv: number, wave: number): PairMesh {
  const pos: number[] = [];
  const tri: number[] = [];
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const u = ((i + 0.2) / nu) * 2 * Math.PI;
      const v = ((j + 0.3) / nv) * 2 * Math.PI;
      const q = r * (1 + wave * Math.sin(5 * u + v));
      pos.push((R + q * Math.cos(v)) * Math.cos(u), (R + q * Math.cos(v)) * Math.sin(u), q * Math.sin(v));
      const [a, b, c, d] = [i * nv + j, ((i + 1) % nu) * nv + j, ((i + 1) % nu) * nv + ((j + 1) % nv), i * nv + ((j + 1) % nv)];
      tri.push(a, b, c, a, c, d);
    }
  return buildPairMesh(pos, tri, 0.01);
}
const at = (deg: number, x: number, y: number, z: number): RelM => {
  const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  return [1, 0, 0, 0, c, -s, 0, s, c, x, y, z] as unknown as RelM;
};

/** VE28-09: mřížka paprsků promítnutím trojúhelníků – stejný odhad průniku jako průchodem stromu */
describe("odhad průniku ze sítí", () => {
  const A = ring(50, 8, 120, 40, 0);
  it("totožné prstence: objem prstence; pootočený prstenec protíná na dvou místech", () => {
    const o = meshOverlap(A, A, at(0, 0, 0, 0))!;
    expect(o.volume / (2 * Math.PI ** 2 * 50 * 64)).toBeCloseTo(1, 1);
    const x = meshOverlap(A, A, at(90, 0, 0, 0))!;
    expect(Math.abs(x.at[0])).toBeLessThan(1); // dvě místa souměrně
    expect(x.box[1][0]).toBeGreaterThan(50);
  });
  it("dotyk a oddělené díly průnik nedají", () => {
    expect(meshOverlap(A, A, at(0, 0, 0, 16))).toBeNull();
    expect(meshOverlap(A, A, at(0, 200, 0, 0))).toBeNull();
  });
});
