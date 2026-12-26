import { describe, expect, it } from "vitest";
import { apply3, rotMatrix, type Mat3 } from "../assembly";
import type { Vec3 } from "../types";
import { alignedShare, bodyOf, congruence, det3, fixedXYZ, localFrame, type Body } from "./congruent";

/** hranol nad mnohoúhelníkem jako síť s plochami */
function prism(poly: [number, number][], h: number, M?: Mat3, t: Vec3 = [0, 0, 0]): Body {
  const at = (p: Vec3): Vec3 => (M ? (apply3(M, p).map((x, i) => x + t[i]) as Vec3) : p);
  const flip = M ? det3(M) < 0 : false;
  const v: number[] = [];
  const tri: number[] = [];
  const g: number[] = [];
  const exact: { face: number; info: never }[] = [];
  const face = (pts: Vec3[]) => {
    const p = flip ? [...pts].reverse() : pts;
    const s = v.length / 3;
    const from = tri.length;
    p.forEach((q) => v.push(...at(q)));
    for (let i = 1; i + 1 < p.length; i++) tri.push(s, s + i, s + i + 1);
    const [a, b, c] = p.slice(0, 3).map(at);
    const [e, f] = [b.map((x, i) => x - a[i]), c.map((x, i) => x - a[i])];
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    exact.push({ face: g.length / 3, info: { kind: "plane", origin: a, normal: n } as never });
    g.push(from, tri.length - from, g.length / 3);
  };
  face(poly.map(([x, y]): Vec3 => [x, y, h]));
  face([...poly].reverse().map(([x, y]): Vec3 => [x, y, 0]));
  poly.forEach(([x, y], i) => {
    const [X, Y] = poly[(i + 1) % poly.length];
    face([[x, y, 0], [X, Y, 0], [X, Y, h], [x, y, h]]);
  });
  const b = bodyOf({ vertices: Float32Array.from(v), triangles: Uint32Array.from(tri), faceGroups: Int32Array.from(g) } as never, { volume: 1, area: 1 }, exact);
  return { ...b, area: b.faces.reduce((s, f) => s + f.area, 0) };
}
/** nesouměrný půdorys (levý × pravý se liší) a souměrný */
const HAND: [number, number][] = [[0, 0], [50, 0], [40, 20], [0, 30]];
const RECT: [number, number][] = [[0, 0], [50, 0], [50, 30], [0, 30]];
const R = rotMatrix([25, -40, 70]);
const MIR: Mat3 = [-1, 0, 0, 0, 1, 0, 0, 0, 1];
const err = (a: Body, m: { R: Mat3; t: Vec3; map: Map<number, number> }, b: Body) => Math.max(...a.faces.map((f) => Math.hypot(...apply3(m.R, f.c).map((x, i) => x + m.t[i] - b.faces.find((g) => g.face === m.map.get(f.face))!.c[i]))));

describe("shodnost těles (N22-09)", () => {
  it("otočený a posunutý díl je týž, poloha sedí na setiny mikrometru", () => {
    const a = prism(HAND, 12);
    const b = prism(HAND, 12, R, [300, -120, 45]);
    const m = congruence(a, b)!;
    expect(m.mirrored).toBe(false);
    expect(err(a, m, b)).toBeLessThan(1e-3);
    expect(m.map.size).toBe(6);
  });
  it("hranol je sám sobě zrcadlem (otočí se) – není hlášený jako zrcadlový; jiná tloušťka nebo posunutý roh nesedí", () => {
    expect(congruence(prism(HAND, 12), prism(HAND, 12, MIR))!.mirrored).toBe(false);
    expect(congruence(prism(RECT, 12), prism(RECT, 12, MIR))!.mirrored).toBe(false);
    expect(congruence(prism(HAND, 12), prism(HAND, 12.1))).toBeNull();
    expect(congruence(prism(HAND, 12), prism([[0, 0], [50, 0], [40, 20.2], [0, 30]], 12))).toBeNull();
  });
  it("místní orientace: natočený hranol se srovná do os a úhly prvků dají totéž otočení", () => {
    const b = prism(RECT, 12, R);
    expect(alignedShare(b)).toBe(0);
    const L = localFrame(b)!;
    const [x, y, z] = fixedXYZ(L);
    const one = (r: Vec3) => rotMatrix(r);
    const back = (p: Vec3) => apply3(one([0, 0, z]), apply3(one([0, y, 0]), apply3(one([x, 0, 0]), p)));
    const q = apply3(L, [3, 5, 7]);
    back([3, 5, 7]).forEach((v, i) => expect(v).toBeCloseTo(q[i], 6));
    expect(localFrame(prism(RECT, 12))).toBeNull();
  });
});
