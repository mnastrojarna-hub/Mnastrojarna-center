/** Oblouk SVG po zaokrouhlení leží na svém místě – i blízko půlkružnice a celé kružnice (export SVG skříní motoru byl odmítnut). */
import { expect, it } from "vitest";
import { svgArcPath } from "../drawing-arcs";
import { readSvgPage } from "../drawing-readback";

const f = (n: number) => (Math.round(n * 1000) / 1000).toString();

it("oblouk zapsaný do SVG neuhne od výkresu", () => {
  let worst = 0;
  for (const r of [0.8, 12.3457, 97.7733, 180.0004])
    for (const da of [0.4, 1.57, 3.1, Math.PI - 1e-4, Math.PI, Math.PI + 1e-4, 3.2, 5, 6.2, 2 * Math.PI - 1e-7, 2 * Math.PI])
      for (const s of [1, -1])
        for (let k = 0; k < 12; k++) {
          const a = { c: [200.12345 + k / 7, 140.98765 - k / 9] as [number, number], r, a0: k * 0.5237, da: s * da };
          const page = readSvgPage(`<svg viewBox="0 0 420 297"><path fill="none" stroke="#111" d="${svgArcPath(a, f)}"/></svg>`);
          const pts = page.lines.flat();
          expect(pts.length).toBeGreaterThan(1);
          for (const q of pts) worst = Math.max(worst, Math.abs(Math.hypot(q[0] - a.c[0], q[1] - a.c[1]) - r));
          // střed oblouku musí být na čáře
          const m = [a.c[0] + r * Math.cos(a.a0 + a.da / 2), a.c[1] + r * Math.sin(a.a0 + a.da / 2)];
          expect(Math.min(...pts.map((q) => Math.hypot(q[0] - m[0], q[1] - m[1])))).toBeLessThan(r * 0.2);
        }
  expect(worst).toBeLessThan(0.01);
});
it("dobře určený oblouk zůstává jedním příkazem", () => {
  expect(svgArcPath({ c: [10, 10], r: 5, a0: 0, da: Math.PI / 2 }, f)).toBe("M 15 10 A 5 5 0 0 1 10 15");
  expect(svgArcPath({ c: [10, 10], r: 5, a0: 0, da: 2 * Math.PI }, f).match(/A/g)).toHaveLength(2);
});
