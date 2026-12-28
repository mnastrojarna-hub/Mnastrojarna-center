/** KT28-10: vlastní kóta při otočení hlavního pohledu ukazuje pořád tentýž bod dílu a leží na téže straně. */
import { describe, expect, it } from "vitest";
import { camOf, type DrawingOptions, type ViewKey, type ViewRotation } from "../drawing";
import type { DrawingAnnotation, Vec2, Vec3 } from "../types";
import { turnOwn } from "./turn-own";

const all = { front: true, top: true, left: true, right: true, back: true, bottom: true, iso: false } as DrawingOptions["views"];
const put = (key: string, rot: ViewRotation, p: Vec3): Vec2 => {
  const { d, x } = camOf(key as ViewKey, rot);
  const u: Vec3 = [d[1] * x[2] - d[2] * x[1], d[2] * x[0] - d[0] * x[2], d[0] * x[1] - d[1] * x[0]];
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  return [dot(p, x), -dot(p, u)];
};

describe("turnOwn", () => {
  for (const to of [90, 180, 270, 1000] as ViewRotation[])
    it(`body kóty po otočení ${to} sedí na tomtéž místě dílu`, () => {
      const P: Vec3 = [12, 7, 5];
      const Q: Vec3 = [12, 7, 40];
      const a = { id: "x", view: "front", type: "dim", kind: "vertical", a: put("front", 0, P), b: put("front", 0, Q), offset: 10 } as DrawingAnnotation;
      const [b] = turnOwn([a], 0, to, all) as (DrawingAnnotation & { a: Vec2; b: Vec2; kind: string; offset: number })[];
      const [p, q] = [put(b.view, to, P), put(b.view, to, Q)];
      [b.a[0] - p[0], b.a[1] - p[1], b.b[0] - q[0], b.b[1] - q[1]].forEach((v) => expect(v).toBeCloseTo(0, 6));
      const along = b.kind === "vertical" ? 1 : 0;
      expect(Math.abs(b.a[along] - b.b[along])).toBeCloseTo(35, 6);
      expect(Math.abs(b.offset)).toBe(10);
    });
  it("strana vidět jen zezadu: body se zrcadlí", () => {
    const P: Vec3 = [12, 7, 5];
    const Q: Vec3 = [12, 7, 40];
    const a = { id: "x", view: "front", type: "dim", kind: "vertical", a: put("front", 0, P), b: put("front", 0, Q), offset: 10 } as DrawingAnnotation;
    const [b] = turnOwn([a], 0, 90, { ...all, front: false } as DrawingOptions["views"]) as (DrawingAnnotation & { a: Vec2; b: Vec2 })[];
    expect(b.view).not.toBe("front");
    const p = put(b.view, 90, P);
    expect([b.a[0] - p[0], b.a[1] - p[1]].every((v) => Math.abs(v) < 1e-9)).toBe(true);
  });
  it("beze změny otočení se nic nemění", () => {
    const l: DrawingAnnotation[] = [];
    expect(turnOwn(l, 90, 90, all)).toBe(l);
  });
});
