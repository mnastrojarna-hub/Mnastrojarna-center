/** VE28-13: obrys velké sestavy vynechává listy, které ho změnit nemohou – výsledek musí být přesně týž jako ze všech bodů. */
import { describe, expect, it } from "vitest";
import { meshWorldBox } from "../engine/asm-box";
import { flattenLeaves } from "../asm-flatten";
import { emptyAssembly, partComponent, sourceKey } from "../assembly";
import { emptyDoc, type BuildResult, type CadDoc, type Vec3 } from "../types";

let seed = 7;
const rnd = (a: number, b: number) => a + ((seed = (seed * 48271) % 2147483647) / 2147483647) * (b - a);

const part = (i: number): CadDoc => ({ ...emptyDoc(), name: `D${i}`, variables: [{ name: "a", expr: String(i) }] });
const mesh = (): BuildResult => {
  const v = new Float32Array(300).map(() => rnd(-20, 30));
  const bbox: [Vec3, Vec3] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  v.forEach((x, i) => { bbox[0][i % 3] = Math.min(bbox[0][i % 3], x); bbox[1][i % 3] = Math.max(bbox[1][i % 3], x); });
  return { mesh: { vertices: v }, metrics: { bbox } } as unknown as BuildResult;
};

describe("obrys sestavy ze sítí", () => {
  it("týž jako hrubou silou ze všech bodů (natočené, rovné i skryté listy)", () => {
    for (let round = 0; round < 25; round++) {
      const parts = [0, 1, 2].map(part);
      const cache = new Map(parts.map((d) => [sourceKey({ kind: "part", doc: d }), mesh()]));
      const n = 1 + Math.floor(rnd(0, 60));
      const doc: CadDoc = {
        ...emptyAssembly("S"),
        components: Array.from({ length: n }, (_, i) => ({
          ...partComponent(parts[i % 3]),
          placement: { position: [rnd(-200, 200), rnd(-200, 200), rnd(-50, 50)] as Vec3, rotation: (i % 4 ? [rnd(0, 360), rnd(0, 360), rnd(0, 360)] : [0, 90, 180]) as Vec3 },
          ...(i > 0 && i % 7 === 0 ? { hidden: true } : {}),
        })),
      };
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      const seen = flattenLeaves(doc).filter((l) => !l.hidden);
      for (const l of seen) {
        const v = cache.get(l.key)!.mesh!.vertices;
        for (let i = 0; i < v.length; i += 3) for (let k = 0; k < 3; k++) {
          const w = l.matrix[k] * v[i] + l.matrix[4 + k] * v[i + 1] + l.matrix[8 + k] * v[i + 2] + l.matrix[12 + k];
          lo[k] = Math.min(lo[k], w);
          hi[k] = Math.max(hi[k], w);
        }
      }
      const r = meshWorldBox(doc, cache, new Set(cache.keys()))!;
      expect(r.approx).toBe(seen.length);
      for (let k = 0; k < 3; k++) {
        expect(r.bbox[0][k]).toBeCloseTo(lo[k], 9);
        expect(r.bbox[1][k]).toBeCloseTo(hi[k], 9);
      }
    }
  });
});
