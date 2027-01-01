/** LT28-13 – průřez skříně proti ručním vzorcům obdélníkové trubky. */
import { describe, expect, it } from "vitest";
import { bendAt, boxOf, plateCompression, plateShear, shearFlow, type P2, type Section } from "./box";

const [b, h, t, tw] = [800, 300, 4, 6];
const split = (a: P2, c: P2, n = 16): P2[] => Array.from({ length: n + 1 }, (_, i) => [a[0] + ((c[0] - a[0]) * i) / n, a[1] + ((c[1] - a[1]) * i) / n]);
const tube = (): Section => ({
  walls: [
    { pts: split([0, h / 2], [b, h / 2]), t, kind: "up" }, { pts: split([b, h / 2], [b, -h / 2]), t: tw, kind: "web" },
    { pts: split([b, -h / 2], [0, -h / 2]), t, kind: "low" }, { pts: split([0, -h / 2], [0, h / 2]), t: tw, kind: "web" },
  ],
  caps: [],
});
describe("průřez skříně", () => {
  it("moment setrvačnosti, ohyb a krut tenkostěnné trubky", () => {
    const q = boxOf(tube());
    const I = 2 * b * t * (h / 2) ** 2 + (2 * tw * h ** 3) / 12;
    expect(q.Ixx / I).toBeCloseTo(1, 9);
    expect(q.Ixz / q.Ixx).toBeCloseTo(0, 9);
    expect(bendAt(q, 1e9, [0, -h / 2])).toBeCloseTo((1e9 * h) / 2 / I, 6);
    expect(bendAt(q, 1e9, [0, h / 2])).toBeLessThan(0);
    expect(q.J / ((4 * (b * h) ** 2) / ((2 * b) / t + (2 * h) / tw))).toBeCloseTo(1, 9);
  });
  it("smyk: uprostřed stojin V·S/(2·I), svisle dohromady V, krut podle Bredta", () => {
    const s = tube();
    const q = boxOf(s);
    const V = 1e5;
    const f = shearFlow(s, q, V, b / 2, 0);
    const up = f.q.reduce((v, e) => v + e.q * (e.b[1] - e.a[1]), 0);
    expect(Math.abs(up / V - 1)).toBeLessThan(5e-4);
    expect(f.q.reduce((v, e) => v + e.q * (e.b[0] - e.a[0]), 0) / V).toBeCloseTo(0, 6);
    const S = b * t * (h / 2) + 2 * tw * (h / 2) * (h / 4);
    const top = Math.max(...f.q.filter((e) => s.walls[e.wall].kind === "web").map((e) => Math.abs(e.q)));
    expect(top / ((V * S) / (2 * q.Ixx))).toBeCloseTo(1, 2);
    expect(Math.abs(f.twist) * b).toBeLessThan(1e-6 * top);
    const T = 3e7;
    const g = shearFlow(s, q, 0, 0, T);
    for (const e of g.q) expect(Math.abs(e.q)).toBeCloseTo(T / (2 * b * h), 6);
    expect(g.twist / (T / q.J)).toBeCloseTo(1, 9);
    // síla mimo střed smyku je totéž jako síla ve středu a krut
    const off = shearFlow(s, q, V, b / 2 + 200, 0);
    const sum = shearFlow(s, q, V, b / 2, -V * 200);
    off.q.forEach((e, i) => expect(e.q).toBeCloseTo(sum.q[i].q, 6));
    expect(off.twist).toBeLessThan(0);
  });
  it("pásnice v rozích: tok se skokem mění o V·A·z/I", () => {
    const s = tube();
    s.caps = [[0, 1], [b, 1], [b, -1], [0, -1]].map(([x, k]) => ({ at: [x, (k * h) / 2] as P2, A: 3000, I: 0, edge: (k * h) / 2 }));
    const q = boxOf(s);
    const f = shearFlow(s, q, 1e5, b / 2, 0);
    expect(f.q.reduce((v, e) => v + e.q * (e.b[1] - e.a[1]), 0) / 1e5).toBeCloseTo(1, 3);
    const [a, c] = [f.q.filter((e) => e.wall === 0).at(-1)!.q, f.q.find((e) => e.wall === 1)!.q];
    const skin = (b * t) / 16 / 2;
    expect(Math.abs(c - a) / ((1e5 * (3000 + skin) * (h / 2) + (1e5 * (h / 32) * tw * (h / 2 - h / 64))) / q.Ixx)).toBeCloseTo(1, 1);
  });
  it("zvlnění desky: k = 4 a 5,35 (dlouhý pás)", () => {
    expect(plateCompression(70_000, 0.3, 2, 100)).toBeCloseTo(4 * 0.9038 * 70_000 * 0.0004, 0);
    expect(plateShear(70_000, 0.3, 2, 100, 1e6)).toBeCloseTo(5.35 * 0.9038 * 70_000 * 0.0004, 0);
  });
});
