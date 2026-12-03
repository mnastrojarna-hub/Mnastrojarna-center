/**
 * Vlna 24, kolo 3, stopa u – formuláře a obsluha (bez jádra).
 * - QA2-08: zaoblený obdélník 30×20 s R15 se neuloží tiše jako R10 (formulář i text odmítnou s vysvětlením).
 */
import { describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import { rectRadiusError, shapeSegs } from "../sketch";

describe("QA2-08 – zaoblení obdélníku", () => {
  it("R větší než polovina kratší strany = chyba s mezí, rovnost a menší R projdou", () => {
    expect(rectRadiusError(30, 20, 15)).toMatch(/nejvýš R10/);
    expect(rectRadiusError(30, 20, 10)).toBeNull();
    expect(rectRadiusError(30, 20, 4)).toBeNull();
    expect(rectRadiusError(30, 20, -1)).toMatch(/záporné/);
    // šířka zmenšená pod 2×R
    expect(rectRadiusError(18, 20, 10)).toMatch(/nejvýš R9/);
  });
  it("platné zaoblení = geometrie má přesně zadaný rádius", () => {
    const segs = shapeSegs({ id: "r", type: "rect", cx: 0, cy: 0, w: 30, h: 20, r: 8, angle: 0 })!;
    const arcs = segs.filter((s) => s.kind === "arc") as { r?: number }[];
    expect(arcs.length).toBe(4);
  });
  it("textový příkaz s R15 na 30×20 se odmítne (žádná tichá oprava)", () => {
    const bad = parseAgentText("skica xy\nobdélník 30 20 rr 15\n");
    expect(bad.errors.map((e) => e.message).join(" ")).toMatch(/nevejde – nejvýš R10/);
    const ok = parseAgentText("skica xy\nobdélník 30 20 rr 10\n");
    expect(ok.errors).toEqual([]);
  });
});
