/**
 * Vlna 24, kolo 2 (stopa x1) – regresní testy anotací 2D editoru (šrafy, kóty, text). Neutrální geometrie.
 */
import { describe, expect, it } from "vitest";
import "../index";
import { hatchLines, hatchSegments } from "./patterns";
import type { DHatch } from "./types";

const sq = (pattern: string): DHatch => ({ id: "h", layer: "0", type: "hatch", pattern, scale: 1, angle: 0, loops: [{ pts: [[0, 0], [50, 0], [50, 50], [0, 50]], outer: true }] }) as unknown as DHatch;
const key = (segs: [number[], number[]][]) => segs.map(([a, b]) => `${a[0].toFixed(3)},${a[1].toFixed(3)}-${b[0].toFixed(3)},${b[1].toFixed(3)}`).sort().join(";");

describe("B68 – ZIGZAG se nekreslí jako SQUARE", () => {
  it("úsečky ZIGZAG a SQUARE se liší; řádky ZIGZAG jsou posunuté o půl periody", () => {
    const z = sq("ZIGZAG");
    const s = sq("SQUARE");
    const zs = hatchSegments(z, hatchLines(z, true)!).segs;
    const ss = hatchSegments(s, hatchLines(s, true)!).segs;
    expect(key(zs)).not.toBe(key(ss));
    // ZIGZAG: vodorovné čárky v řadě y = 3,175 začínají v x = 3,175 (posun 1/8" podél čáry), ne v x = 0
    const row = zs.filter(([a, b]) => Math.abs(a[1] - 3.175) < 1e-6 && Math.abs(b[1] - 3.175) < 1e-6).map(([a]) => a[0]).sort((p, q) => p - q);
    expect(row[0]).toBeCloseTo(3.175, 6);
  });
});
