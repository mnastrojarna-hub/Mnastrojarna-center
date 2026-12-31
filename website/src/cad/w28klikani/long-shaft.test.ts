import { expect, it } from "vitest";
import { makeScene, type Occluder } from "../w27velky/visible";

/** trojúhelník (u, v, z po vrcholech) jako výskyt v pohledu */
const tri = (p: number[], tol = 0.05): Occluder => ({
  p: Float64Array.from(p),
  t: Uint32Array.from([0, 1, 2]),
  tol,
  lo: [0, 1, 2].map((k) => Math.min(p[k], p[k + 3], p[k + 6])) as [number, number, number],
  hi: [0, 1, 2].map((k) => Math.max(p[k], p[k + 3], p[k + 6])) as [number, number, number],
});

it("MO28-100: povrchová přímka dlouhého hřídele zmizí za pouzdrem, i když leží kousek vedle své sítě", () => {
  // tři metry dlouhý a 3 mm široký trojúhelník hřídele stoupá k pozorovateli; pouzdro je u bodu 200 o 120 před ním
  const shaft = tri([0, 0, 0, 3000, 0, 2400, 3000, 3, 2400], 0.5);
  const sleeve = tri([100, -400, 280, 300, -400, 280, 200, 400, 280]);
  const line: [number, number][] = [[0, -0.6], [3000, -0.6]];
  const seen = makeScene([shaft, sleeve]).visible(0, line);
  expect(seen).not.toBeNull();
  const hidden = seen!.length === 2 ? (seen![1][0] - seen![0][1]) * 3000 : 0;
  expect(hidden).toBeGreaterThan(90);
  // pouzdro za hřídelem nezakryje nic
  expect(makeScene([shaft, tri([100, -400, 40, 300, -400, 40, 200, 400, 40])]).visible(0, line)).toBeNull();
});
