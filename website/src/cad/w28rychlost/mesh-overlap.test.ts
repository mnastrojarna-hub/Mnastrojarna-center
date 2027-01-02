import { describe, expect, it } from "vitest";
import { buildPairMesh, type PairMesh, type RelM } from "../pair-mesh";
import { meshOverlap, movedBox } from "../pair-overlap";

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
  it("setiny mm³ na dotyku nejsou průnik, půl milimetru přes sebe ano (LT28-19)", () => {
    expect([0.07, 0.08, 0.09, 0.1, 0.11].map((d) => meshOverlap(A, A, at(0, 116 - d, 0, 0))?.volume ?? 0).filter((v) => v > 0 && v < 0.05)).toEqual([]);
    expect(meshOverlap(A, A, at(0, 115.5, 0, 0))!.volume).toBeGreaterThan(0.1);
  });
  it("poloha kterékoli z obou sítí a prohození dílů dávají stejný objem (výřez sítě a potvrzení v souřadnicích druhého dílu)", () => {
    const small = ring(9, 3, 60, 24, 0.1);
    const m = [0.36, 0.48, -0.8, -0.8, 0.6, 0, 0.48, 0.64, 0.6, 46, 6, 3] as unknown as RelM;
    const back = [0.36, -0.8, 0.48, 0.48, 0.6, 0.64, -0.8, 0, 0.6, -(0.36 * 46 - 0.8 * 6 + 0.48 * 3), -(0.48 * 46 + 0.6 * 6 + 0.64 * 3), -(-0.8 * 46 + 0.6 * 3)] as unknown as RelM;
    const p = meshOverlap(A, small, m)!;
    const q = meshOverlap(small, A, back)!;
    expect(p.volume).toBeGreaterThan(300);
    expect(q.volume / p.volume).toBeCloseTo(1, 1);
    // krajní souřadnice přesně jako přímým výpočtem ze všech vrcholů
    const box = movedBox(small, m);
    for (let k = 0; k < 3; k++) {
      const c = Array.from({ length: small.pos.length / 3 }, (_, i) => m[k * 3] * small.pos[i * 3] + m[k * 3 + 1] * small.pos[i * 3 + 1] + m[k * 3 + 2] * small.pos[i * 3 + 2] + m[9 + k]);
      expect(box[0][k]).toBeCloseTo(Math.min(...c), 9);
      expect(box[1][k]).toBeCloseTo(Math.max(...c), 9);
    }
  });
});
