/**
 * Vlna 24 – integrace (e2e cad-drawing-smart, příklad C): kružnice díry se závitem má z projekce rozsah 2π − 6e-8 rad.
 * SVG ji psalo jedním obloukem A se shodným počátkem a koncem – takový oblouk prohlížeč nenakreslí a zpětné čtení (R19)
 * hlásilo „chybí čáry listu: 2“ (export SVG agenta odmítnut). Skoro celá kružnice = celá (dva půloblouky, DXF CIRCLE).
 */
import { describe, expect, it } from "vitest";
import { cadArcAngles, svgArcPath } from "./drawing-arcs";
import { readSvgPage } from "./drawing-readback";

const f = (n: number) => (Math.round(n * 1000) / 1000).toString();
const svgOf = (d: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 297"><path fill="none" stroke="#111" d="${d}"/></svg>`;

describe("skoro celá kružnice v SVG / DXF (drawing-arcs)", () => {
  const nearFull = { c: [73, 180.99999995] as [number, number], r: 3.4, a0: 1.46e-8, da: 2 * Math.PI - 5.8e-8 };

  it("SVG: dva půloblouky – počátek ≠ konec každého oblouku, zpětné čtení dá uzavřenou kružnici", () => {
    const d = svgArcPath(nearFull, f);
    expect(d.match(/ A /g)).toHaveLength(2);
    const page = readSvgPage(svgOf(d));
    expect(page.lines).toHaveLength(1);
    const pts = page.lines[0];
    const xs = pts.map((p) => p[0]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(6.8, 2);
  });

  it("SVG: obyčejný oblouk zůstane jedním příkazem A", () => {
    expect(svgArcPath({ c: [0, 0], r: 5, a0: 0, da: Math.PI / 2 }, f).match(/ A /g)).toHaveLength(1);
    expect(svgArcPath({ c: [0, 0], r: 5, a0: 0, da: (3 * Math.PI) / 2 }, f).match(/ A /g)).toHaveLength(1);
  });

  it("DXF / DWG: skoro celá kružnice je CIRCLE, oblouk 359° dál ARC", () => {
    expect(cadArcAngles(nearFull).full).toBe(true);
    expect(cadArcAngles({ c: [0, 0], r: 5, a0: 0, da: (359 * Math.PI) / 180 }).full).toBe(false);
  });
});
