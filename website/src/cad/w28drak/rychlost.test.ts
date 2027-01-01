/** LT28-12 – zrychlená kontrola a stavba letadla nesmí změnit výsledek: mezera 4 mm, zásah, díl uvnitř dílu, objem z mezipaměti. */
import * as r from "replicad";
import { beforeAll, expect, it } from "vitest";
import { partEntry } from "../asm-kernel";
import { pairGap, pairGapStats, clearPairGapCache } from "../pair-gap";
import { realKernel } from "../w26drobnosti/real-run";
import { addFace, splineMass } from "../w28motor/spline-mass";
import { parseCraft } from "./parse";
import { buildCraft } from "./solids";

beforeAll(async () => void (await realKernel()), 120_000);
const at = (x: number, y: number, z: number) => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z];
const craft = "trup délka 24 m průměr 2,6 m stěna 3; křídlo v 9 m 0,8 m -0,8 m hloubka 3,6 m profil 2412 nastavení 2 stěna 4; úsek 10 m hloubka 1,6 m šíp 12 vzepětí 5; gondola \"M\" v 8,4 m 3,6 m -2 m průměr 1,2 m délka 3 m";

it("trup a křídlo 4 mm od sebe rozhodnou jen sousední plochy, zásah hrubá fáze nepustí", { timeout: 400_000 }, async () => {
  const d = buildCraft(parseCraft(craft));
  const body = async (re: RegExp) => {
    const c = d.components!.find((x) => re.test(x.name))!;
    return (await partEntry(c.name, c.source)).body!;
  };
  const [hull, wing, strut] = [await body(/^Trup/), await body(/^Křídlo.*pravá/), await body(/^Stojina/)];
  clearPairGapCache();
  const g = pairGap("t", hull, "k", wing, at(0, 0, 0), false, true);
  expect(g?.separated).toBe(true);
  expect(g!.lb).toBeGreaterThan(0);
  expect(g!.d).toBeLessThan(4.5);
  expect([pairGapStats.separated2, pairGapStats.meshes2]).toEqual([1, 0]);
  expect(pairGap("t", hull, "k", wing, at(0, -6, 0), false, true)).toBeNull(); // o 6 mm blíž zasahuje do trupu
  expect(pairGap("k", wing, "s", strut, at(0, 0, 0), false, true)?.separated).toBe(true); // celá v obálce křídla
  expect(pairGap("k", wing, "s", strut, at(0, 0, 8), false, true)).toBeNull();
});

it("díl celý uvnitř plného dílu není oddělený", { timeout: 60_000 }, () => {
  const ball = (by: number) => r.drawEllipse(1000 - by, 800 - by).sketchOnPlane("XY", by).extrude(2000 - 2 * by) as r.Shape3D;
  clearPairGapCache();
  const [big, small] = [ball(0), ball(1)];
  expect(pairGap("v", big, "m", small, at(0, 0, 0), false, true)?.separated ?? false).toBe(false);
  expect(pairGapStats.meshes1).toBe(2); // rozhodovaly opravdu sítě
  const tight = ball(0.3); // mezera menší než odchylky sítí: rozhodují jemné sítě ploch a bod skořepiny
  expect(pairGap("v", big, "t", tight, at(0, 0, 0), false, true)?.separated ?? false).toBe(false);
  expect(pairGap("t", tight, "v", big, at(0, 0, 0), false, true)?.separated ?? false).toBe(false);
  expect(pairGapStats.tris2).toBeGreaterThan(0);
  expect(pairGap("m", small, "v", big, at(0, 0, 0), false, true)?.separated ?? false).toBe(false);
});

it("objem po prvcích z mezipaměti ploch je stejný jako spočtený znovu", { timeout: 400_000 }, async () => {
  const d = buildCraft(parseCraft(craft));
  const c = d.components!.find((x) => /^Křídlo.*pravá/.test(x.name))!;
  const wing = (await partEntry("znovu", c.source)).body!.clone() as r.Shape3D;
  const oc = r.getOC() as never as Record<string, never>;
  const fresh = (s: r.Shape3D) => {
    const sum = new Float64Array(11);
    for (const f of s.faces) addFace(oc, f.wrapped, sum);
    return sum;
  };
  const check = (s: r.Shape3D) => {
    const [m, w] = [splineMass(s)!, fresh(s)];
    expect(m.volume / w[0]).toBeCloseTo(1, 10);
    expect(m.area / w[1]).toBeCloseTo(1, 10);
    expect(m.com[1] / (w[3] / w[0])).toBeCloseTo(1, 10);
    return m.volume;
  };
  const v = check(wing);
  const box = r.makeBox([9000, 4000, -3000], [14000, 4500, 3000]);
  const [cut, rest] = [wing.cut(box as never) as r.Shape3D, wing.intersect(box as never) as r.Shape3D];
  expect((check(cut) + check(rest)) / v).toBeCloseTo(1, 7);
  // posunuté těleso má jiný integrál – nesmí se vzít ten původní
  const far = wing.clone().translate([0, 100, 0]) as r.Shape3D;
  expect(check(far) / v).toBeCloseTo(1, 7);
  expect(splineMass(far)!.com[1] - splineMass(wing)!.com[1]).toBeCloseTo(100, 3);
});
