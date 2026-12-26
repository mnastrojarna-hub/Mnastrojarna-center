/** Vlna 27: pozice po směru hodin kolem pohledu (ISO 6433) a formát listu malé sestavy (V26-11). */
import { describe, expect, it } from "vitest";
import type { Vec2 } from "../types";
import { sheetOptions } from "../drawing-agent";
import { testKit } from "../w26vykres/testkit";
import { clockwiseRing, ringDisorder, ringSpots } from "./ring-order";

const at = (...c: Vec2[]) => c.map((q, i) => ({ n: i + 1, c: q }));

describe("pořadí kroužků", () => {
  it("jedna řada se čte zleva doprava a shora dolů, víc stran po směru hodin od kterékoli strany", () => {
    expect(ringDisorder(at([0, 0], [10, 0], [20, 0]))).toBeNull();
    expect(ringDisorder(at([20, 0], [10, 0], [0, 0]))).toBe("3-2-1");
    expect(ringDisorder(at([0, 0], [0, 10], [0, 20]))).toBeNull();
    // nahoře 1-2, vpravo 3, dole zprava doleva 4-5, vlevo 6
    const ring = at([10, 0], [30, 0], [40, 15], [30, 30], [10, 30], [0, 15]);
    expect(ringDisorder(ring)).toBeNull();
    expect(ringDisorder([...ring.slice(3), ...ring.slice(0, 3)].map((q, i) => ({ ...q, n: i + 1 })))).toBeNull();
    const [a, b, ...rest] = ring;
    expect(ringDisorder([{ ...a, n: 2 }, { ...b, n: 1 }, ...rest].sort((x, y) => x.n - y.n))).toMatch(/^\d(-\d){5}$/);
    // kroužek mimo řadu své strany
    expect(ringDisorder(at([10, 0], [20, 3], [40, 15], [30, 30]))).not.toBeNull();
  });
  it("najde čisté rozmístění podle čísel bez křížení odkazů", () => {
    const spots = ringSpots({ x: 0, y: 0, w: 100, h: 60 }, () => 12);
    const anchors: Vec2[][] = [[[20, 50]], [[30, 10]], [[80, 15]], [[75, 45]]];
    const r = clockwiseRing({ spots, anchors, gap: 10, cost: (p, a) => Math.hypot(p[0] - a[0], p[1] - a[1]), clash: () => false })!;
    expect(ringDisorder(r.row.map((q, i) => ({ n: i + 1, c: q.p })))).toBeNull();
    expect(clockwiseRing({ spots, anchors, gap: 10, cost: () => null, clash: () => false })).toBeNull();
  });
});

/** deska s čepy a kostkami – syntetické sestavy, kterým `výkres auto` dávalo A1 */
const plate = (dims: string, top: number, parts: [string, number, number][]) => [
  'nový díl "Deska"', `kvádr ${dims}`,
  ...parts.flatMap(([shape], i) => [`nový díl "D${i + 2}"`, shape]),
  'nová sestava "S"', 'vložit "Deska" ukotvit',
  ...parts.map(([, x, y], i) => `vložit "D${i + 2}" v ${x} ${y} ${top}`),
  "výkres auto", "výkres hodnocení",
];
const PEG = "válec 8 30", BLOCK = "kvádr 11 15 55", STUB = "válec 14 20", CUBE = "kvádr 17 21 50", POST = "válec 20 70";

describe("výkres auto malé sestavy", async () => {
  const run = await testKit();
  const sheet = async (lines: string[]) => {
    const x = await run(lines);
    return { x, o: sheetOptions(x.doc!.drawings![0]), score: x.r.entries.filter((e) => e.code === "drawing.score").pop()!.text };
  };
  it("deska 90 × 200 s nadpisem řezu na středicí značce a pozicí u kóty: A3 1:2, ne A1", async () => {
    const { x, o, score } = await sheet(plate("90 200 25", 25, [[PEG, 18, 66.667], [BLOCK, 36, 100], [STUB, 54, 100], [CUBE, 72, 66.667]]));
    expect(o.sheet, x.txt).toBe("A3");
    expect(x.txt).not.toMatch(/drawing\.overlap/);
    expect(score).not.toMatch(/nejsou v řadě|překryv/);
  }, 240_000);
  it("deska 400 × 150: A3 1:2 a pozice 1-3-4-6 v jedné řadě pod řezem", async () => {
    const { x, o, score } = await sheet(plate("400 150 25", 25, [[PEG, 66.667, 50], [BLOCK, 133.333, 75], [STUB, 200, 75], [CUBE, 266.667, 50], [POST, 333.333, 75]]));
    expect(o.sheet, x.txt).toBe("A3");
    expect(score).not.toMatch(/nejsou v řadě|kóta vede poznámkou/);
  }, 240_000);
});
