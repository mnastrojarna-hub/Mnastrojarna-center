import { describe, expect, it } from "vitest";
import { apply3, rotMatrix } from "./assembly";
import { axisAngle, fitPairs, motorTargetValue, pickGeo, pickProblem, toLocal } from "./geo-pick";
import type { Vec3 } from "./types";

const near = (a: Vec3, b: Vec3, eps = 1e-6) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], -Math.log10(eps)));
const AT = { compId: "k1", ent: "edge" as const, index: 3 };

describe("geo-pick – výběr z geometrie (z2)", () => {
  const moved = { position: [100, 0, 0] as Vec3, rotation: [0, 0, 90] as Vec3 };
  it("vrchol, kružnice, úsečka, rovina a válec se převedou do světa", () => {
    near(pickGeo({ kind: "point", origin: [10, 0, 0], normal: [0, 0, 1] }, moved, { ...AT, ent: "vertex" }).point, [100, 10, 0]);
    const c = pickGeo({ kind: "circle", origin: [10, 0, 5], normal: [0, 0, 1], radius: 4, pts: [[14, 0, 5], [10, 4, 5], [6, 0, 5]] }, moved, AT);
    near(c.point, [100, 10, 5]);
    near(c.axis!.dir, [0, 0, 1]);
    expect(c.text).toContain("střed kružnice R4");
    // uchopený konec oblouku má přednost před středem
    near(pickGeo({ kind: "circle", origin: [10, 0, 5], normal: [0, 0, 1], radius: 4, pts: [[14, 0, 5], [6, 0, 5]] }, moved, { ...AT, at: "end" }).point, [100, 6, 5]);
    const l = pickGeo({ kind: "line", origin: [0, 0, 0], normal: [1, 0, 0], pts: [[0, 0, 0], [20, 0, 0]] }, moved, { ...AT, at: "mid" });
    near(l.point, [100, 10, 0]);
    near(l.axis!.dir, [0, 1, 0]);
    const p = pickGeo({ kind: "plane", origin: [0, 0, 10], normal: [0, 0, 1] }, moved, { ...AT, ent: "face", click: [103, 4, 10.2] });
    near(p.point, [103, 4, 10]);
    expect(pickProblem("plane", p)).toBeNull();
    expect(pickProblem("axis", p)).toMatch(/osa/);
    const cy = pickGeo({ kind: "cylinder", origin: [0, 0, 0], normal: [0, 0, 1], radius: 5, extent: [0, 30] }, { position: [0, 0, 0], rotation: [0, 0, 0] }, { ...AT, ent: "face", click: [5, 0, 12] });
    near(cy.point, [0, 0, 12]);
    near(cy.axis!.origin, [0, 0, 15]);
    expect(pickProblem("axis", cy)).toBeNull();
    expect(pickProblem("face", cy)).toBeNull();
    expect(pickProblem("edge", cy)).toMatch(/hranu/);
  });
  it("svět → souřadnice komponenty je inverze umístění", () => {
    const w: Vec3 = [100, 10, 5];
    near(toLocal(moved, w), [10, 0, 5]);
  });
  it("cíl lineárního motoru: k bodu, k rovině, s mezerou", () => {
    // řízený díl jede ve směru −Z, když hodnota roste; bod dílu v Z = 50, cíl v Z = 20 → hodnota + 30
    expect(motorTargetValue({ current: 57.5, axisDir: [0, 0, -1], from: [0, 0, 50], to: [5, 5, 20] })).toBeCloseTo(87.5, 9);
    expect(motorTargetValue({ current: 0, axisDir: [0, 0, -1], from: [0, 0, 50], to: [0, 0, 20], gap: 2 })).toBeCloseTo(28, 9);
    // rovina šikmo k ose: průsečík přímky pohybu s rovinou
    expect(motorTargetValue({ current: 0, axisDir: [1, 0, 0], from: [0, 0, 0], to: [10, 50, 0], toNormal: [1, 0, 0] })).toBeCloseTo(10, 9);
  });
  it("zarovnání 3 páry bodů: obecné natočení a posun, chybový stav pro body na přímce", () => {
    const R = rotMatrix([17, -33, 128]);
    const t: Vec3 = [12.5, -4, 30];
    const A: Vec3[] = [[0, 0, 0], [40, 0, 0], [0, 25, 10]];
    const B = A.map((p) => apply3(R, p).map((v, i) => v + t[i]) as Vec3);
    const f = fitPairs(A, B);
    if ("error" in f) throw new Error(f.error);
    expect(f.maxErr).toBeLessThan(1e-9);
    f.R.forEach((v, i) => expect(v).toBeCloseTo(R[i], 9));
    near(f.t, t);
    const aa = axisAngle(f.R);
    expect(aa.deg).toBeGreaterThan(0);
    expect(fitPairs([[0, 0, 0], [1, 0, 0], [2, 0, 0]], B)).toHaveProperty("error");
    expect(fitPairs(A.slice(0, 2), B.slice(0, 2))).toHaveProperty("error");
    // 180° kolem Y
    const R180 = rotMatrix([0, 180, 0]);
    const a180 = axisAngle(R180);
    expect(a180.deg).toBeCloseTo(180, 6);
    expect(Math.abs(a180.axis[1])).toBeCloseTo(1, 6);
  });
});
