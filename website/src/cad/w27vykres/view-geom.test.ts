import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { clipPolyRect, cropEdges, isoCam, ISO_PRESETS, isoPresetOf, projectedView } from "./view-geom";
import { shadedPng, zlibRuns } from "./shade";
import type { Vec2, Vec3 } from "../types";

const near = (a: Vec3, b: Vec3) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6));
describe("vlna 27: geometrie pohledů", () => {
  it("kamera ISO: svislice nahoru, otočení o 360° nic nemění", () => {
    for (const p of ISO_PRESETS) {
      const c = isoCam({ dir: p.dir });
      expect(c.d[0] * c.x[0] + c.d[1] * c.x[1] + c.d[2] * c.x[2]).toBeCloseTo(0);
      const up = [c.d[1] * c.x[2] - c.d[2] * c.x[1], c.d[2] * c.x[0] - c.d[0] * c.x[2], c.d[0] * c.x[1] - c.d[1] * c.x[0]];
      expect(up[2]).toBeGreaterThan(0.5);
      near(isoCam({ dir: p.dir, rot: 360 }).x, c.x);
      expect(isoPresetOf(p.dir)?.id).toBe(p.id);
    }
    expect(isoPresetOf([1, 2, 3])).toBeUndefined();
  });
  it("výřez čáry a hranice jen tam, kde se dílu dotýká", () => {
    const parts = clipPolyRect([[-5, 5], [15, 5], [15, 20], [5, 20], [5, -5]] as Vec2[], [0, 0, 10, 10]);
    expect(parts).toEqual([[[0, 5], [10, 5]], [[5, 10], [5, 0]]]);
    expect(cropEdges([0, 0, 10, 10], [0, 0, 20, 10], 0.2)).toHaveLength(1);
    expect(cropEdges([-1, -1, 30, 30], [0, 0, 20, 10], 0.2)).toHaveLength(0);
  });
  it("promítání metodou 1 a 3", () => {
    const cams = { front: { d: [0, -1, 0] as Vec3, x: [1, 0, 0] as Vec3 }, left: { d: [-1, 0, 0] as Vec3, x: [0, -1, 0] as Vec3 }, right: { d: [1, 0, 0] as Vec3, x: [0, 1, 0] as Vec3 }, top: { d: [0, 0, 1] as Vec3, x: [1, 0, 0] as Vec3 }, bottom: { d: [0, 0, -1] as Vec3, x: [1, 0, 0] as Vec3 } };
    expect(projectedView(cams.front, "r", "E", cams)).toBe("left");
    expect(projectedView(cams.front, "r", "A", cams)).toBe("right");
    expect(projectedView(cams.front, "b", "E", cams)).toBe("top");
    expect(projectedView(cams.front, "t", "A", cams)).toBe("top");
  });
  it("zlib a stínovaný obrázek jdou rozbalit zpět", () => {
    const d = Uint8Array.from({ length: 5000 }, (_, i) => (i % 101 < 60 ? 200 : (i * 7) % 256));
    expect(Buffer.from(inflateSync(zlibRuns(d, 101))).equals(Buffer.from(d))).toBe(true);
    const url = shadedPng({ vertices: [0, 0, 0, 10, 0, 0, 0, 0, 10], triangles: [0, 1, 2] }, { d: [0, -1, 0], x: [1, 0, 0] }, { x0: 0, y0: -10, w: 10, h: 10 }, 50);
    const png = Buffer.from(url.split(",")[1], "base64");
    const at = png.indexOf("IDAT");
    const raw = inflateSync(png.subarray(at + 4, at + 4 + png.readUInt32BE(at - 4)));
    expect(raw.length).toBe(51 * 50);
    expect(raw[51 * 45 + 1 + 5]).toBeLessThan(255); // uvnitř trojúhelníku
    expect(raw[51 * 5 + 1 + 45]).toBe(255); // mimo
  });
});
