/** KT28-18: dráha řetězu ručně ověřitelnými počty a řetěz v sestavě (vymyšlená kola). */
import { describe, expect, it } from "vitest";
import { chainPath, pathAt } from "./chain-path";

const TAU = 2 * Math.PI;
describe("dráha kolem kol", () => {
  it("dvě stejná kola: 2a/p + z roztečí, opásání 180°, čepy na roztečných kružnicích", () => {
    const P = chainPath([{ c: [0, 0], r: 50, z: 20 }, { c: [300, 0], r: 50, z: 20 }], 15)!;
    expect(P.total).toBeCloseTo((2 * 300) / 15 + 20, 9);
    expect(P.wrap.map((w) => w / Math.PI)).toEqual([expect.closeTo(1, 9), expect.closeTo(1, 9)]);
    // na první kolo se najíždí nahoře (90°), po 10 zubech je dole a jede k druhému kolu
    expect(pathAt(P, 0).p).toEqual([expect.closeTo(0, 9), expect.closeTo(50, 9)]);
    expect(pathAt(P, 5).p).toEqual([expect.closeTo(-50, 9), expect.closeTo(0, 9)]);
    expect(pathAt(P, 12).p).toEqual([expect.closeTo(30, 9), expect.closeTo(-50, 9)]);
  });
  it("různá kola: opásání 180° ∓ 2·asin((R−r)/a) a tečna √(a²−(R−r)²)", () => {
    // R − r = 30, a = 50 → přímý úsek 40, úhel asin 0,6
    const P = chainPath([{ c: [0, 0], r: 10, z: 0 }, { c: [50, 0], r: 40, z: 0 }], 1)!;
    const g = Math.asin(0.6);
    expect(P.wrap[0]).toBeCloseTo(Math.PI - 2 * g, 9);
    expect(P.wrap[1]).toBeCloseTo(Math.PI + 2 * g, 9);
    expect(P.total).toBeCloseTo(80 + 10 * (Math.PI - 2 * g) + 40 * (Math.PI + 2 * g), 9);
  });
  it("napínák zvenku dráhu prodlouží a obíhá opačně; překryté kolo dráhu nemá", () => {
    const w = [{ c: [0, 0] as [number, number], r: 50, z: 0 }, { c: [300, 0] as [number, number], r: 50, z: 0 }];
    const free = chainPath(w, 1)!.total;
    // kolo 0 → (dole) → kolo 1 → napínák nad horní větví tlačí dolů o 10 mm
    const P = chainPath([...w, { c: [150, 60], r: 20, z: 0, out: true }], 1)!;
    expect(P.total).toBeGreaterThan(free);
    expect(P.wrap[0] + P.wrap[1] - P.wrap[2]).toBeCloseTo(TAU, 9);
    expect(chainPath([w[0], { c: [10, 0], r: 20, z: 0 }], 1)).toBeNull();
  });
});
