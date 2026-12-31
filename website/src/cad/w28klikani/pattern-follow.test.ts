// MO28-104: kusy pole jdou se vzorem a nepočítají se jako volné díly
import { describe, expect, it } from "vitest";
import { patternComponent, type CompPattern } from "../assembly";
import type { FaceGeo, GeoProvider } from "../mates";
import { solveStatic } from "../mates-static";
import { emptyDoc, type AsmComponent, type CadDoc, type Mate } from "../types";
import { patternOf, releasePattern } from "./comp-pattern";
import { followPattern, patternHeld } from "./pattern-follow";

const comp = (id: string, x = 0, fixed = false): AsmComponent => ({ id, name: id, source: { kind: "part", doc: emptyDoc(id) }, placement: { position: [x, 0, 0], rotation: [0, 0, 0] }, ...(fixed ? { fixed } : {}) });
const ring: CompPattern = { kind: "circular", count: 6, angle: 360, axis: "X", center: [0, 0, 0] };
// plocha pevného dílu míří proti ploše vzoru: vzdálenost = X vzoru
const geo: GeoProvider = (r): FaceGeo => ({ kind: "plane", origin: [0, 0, 0], normal: [r.compId === "b" ? 1 : -1, 0, 0] });
const gap = (value: number, a = "v"): Mate => ({ id: "m", type: "distance", a: { compId: a, face: 0 }, b: { compId: "b", face: 0 }, value });
const base = (): CadDoc => patternComponent({ ...emptyDoc("S"), kind: "assembly", components: [comp("b", 0, true), comp("v", 100)] }, "v", ring);
const xs = (c: readonly AsmComponent[]) => c.filter((k) => k.id !== "b").map((k) => Math.round(Math.abs(k.placement.position[0]) * 1000) / 1000);

describe("kusy pole drží vzor (MO28-104)", () => {
  it("změna hodnoty vazby vzoru posune celé pole", () => {
    const r = solveStatic({ ...base(), mates: [gap(105)] }, geo);
    expect(xs(r.components)).toEqual(Array(6).fill(105));
    expect(r.moved).toHaveLength(6);
  });

  it("přesun vzoru rukou vezme kusy s sebou, rozpojené pole ne", () => {
    const move = (d: CadDoc) => ({ ...d, components: d.components!.map((c) => (c.id === "v" ? { ...c, placement: { ...c.placement, position: [130, 0, 0] as [number, number, number] } } : c)) });
    const d = base();
    const n = followPattern(d, move(d));
    expect(xs(n.components!)).toEqual(Array(6).fill(130));
    expect(patternHeld(n).size).toBe(5);
    const free = releasePattern(d, patternOf(d, "v")!.id);
    expect(xs(followPattern(free, move(free)).components!).filter((x) => x === 130)).toHaveLength(1);
  });

  it("kus odsunutý ze svého místa nebo s vlastní vazbou zůstane, kde je", () => {
    const d = base();
    const [a, b] = d.components!.filter((c) => c.pattern && c.id !== "v").map((c) => c.id);
    const odd: CadDoc = { ...d, components: d.components!.map((c) => (c.id === a ? { ...c, placement: { ...c.placement, position: [50, 0, 0] } } : c)), mates: [gap(100, b)] };
    const held = patternHeld(odd);
    expect(held.has(a) || held.has(b)).toBe(false);
    expect(held.size).toBe(3);
  });
});
