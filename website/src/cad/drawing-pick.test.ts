/** Vlna 24, stopa d: kandidáti výběru nástroje Kóta (B07a/b, Q-U12c) a přichycení značky drsnosti (C11). */
import { describe, expect, it } from "vitest";
import type { ViewEnt } from "./drawing";
import { candLabel, pickCandidates, snapToOutline } from "./drawing-pick";

const circle = (r: number): ViewEnt => ({ t: "arc", c: [0, 0], r, a0: 0, da: 2 * Math.PI });

describe("pickCandidates", () => {
  it("B07a: soustředné kružnice Ø85 / Ø90 – obě v seznamu, nejbližší první, popis „kružnice Ø…“", () => {
    const c = pickCandidates([circle(42.5), circle(45)], [44, 0], 3);
    const circles = c.filter((x) => x.pick.kind === "circle");
    expect(circles.map(candLabel)).toEqual(["kružnice Ø90", "kružnice Ø85"]);
  });
  it("B07b: střed kružnice u kurzoru má přednost a vlastní druh", () => {
    const ents: ViewEnt[] = [circle(5), { t: "line", a: [0.5, -10], b: [0.5, 10] }];
    const c = pickCandidates(ents, [0.2, 0.1], 3);
    expect(c[0].what).toBe("center");
    expect(candLabel(c[0])).toBe("střed kružnice");
    expect(c.some((x) => x.what === "edge")).toBe(true);
  });
  it("Q-U12c: u vrcholu je vrchol před hranou (120 z vrcholů, ne 112 z hrany)", () => {
    const ents: ViewEnt[] = [{ t: "line", a: [0, 0], b: [120, 0] }, { t: "line", a: [0, 0], b: [0, 50] }];
    const c = pickCandidates(ents, [0.3, 0.4], 3);
    expect(c[0]).toMatchObject({ what: "vertex", pick: { kind: "point", p: [0, 0] } });
    expect(c.filter((x) => x.what === "edge")).toHaveLength(2);
  });
  it("skrytá hrana až za viditelnou", () => {
    const c = pickCandidates([{ t: "line", a: [0, 0.2], b: [100, 0.2], hidden: true }, { t: "line", a: [0, 0], b: [100, 0] }], [50, 0.5], 3);
    expect(c.map((x) => x.hidden)).toEqual([false, true]);
  });
});

describe("snapToOutline (C11)", () => {
  const polys = [
    { layer: "visible", pts: [[0, 0], [100, 0], [100, 50], [0, 50], [0, 0]] as [number, number][] },
    { layer: "hatch", pts: [[40, 20], [60, 30]] as [number, number][] },
  ];
  it("klik u obrysu → bod na obrysu", () => {
    expect(snapToOutline(polys, [50, 2], 5)).toEqual([50, 0]);
  });
  it("klik do volné plochy (uvnitř díry, na šrafě) → null", () => {
    expect(snapToOutline(polys, [50, 25], 5)).toBeNull();
  });
});
