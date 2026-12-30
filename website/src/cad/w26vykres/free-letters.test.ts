import { describe, expect, it } from "vitest";
import type { DText, Poly } from "../drawing";
import { freeLetters } from "./free-letters";

const letter = (x: number, y: number): DText => ({ x, y, s: "A", size: 5, anchor: "middle", bold: true, layer: "text" });
const line = (x: number, layer: Poly["layer"] = "dim"): Poly => ({ layer, pts: [[x, 0], [x, 200]], u: "dim:a1" });

describe("písmeno řezu u čáry kóty", () => {
  it("těsně u čáry se odsune, volné zůstane", () => {
    const t = letter(67.5, 98);
    expect(freeLetters([t], { polys: [] }, { polys: [line(65.4)], texts: [] }, new Set())[0].x).toBeGreaterThan(67.5);
    expect(freeLetters([t], { polys: [] }, { polys: [line(60)], texts: [] }, new Set())[0]).toBe(t);
  });
  it("neodsune se na hranu pohledu; písmeno detailu nechá na místě", () => {
    const t = letter(67.5, 98);
    const r = freeLetters([t], { polys: [line(70.2, "visible")] }, { polys: [line(65.4)], texts: [] }, new Set())[0];
    expect(r.x + 1.8).toBeLessThan(70.2);
    expect(freeLetters([t], { polys: [] }, { polys: [line(65.4)], texts: [] }, new Set(["A"]))[0]).toBe(t);
  });
});
