/** MO28-58: hrana je celá, nebo žádná – tečky a čárky z průmětu zkroucených lopatek na listu velké sestavy nejsou. */
import * as r from "replicad";
import { beforeAll, describe, expect, it } from "vitest";
import { placed, shapeOfDoc } from "../asm-kernel";
import { projectView } from "../drawing";
import type { Placement, Vec2 } from "../types";
import { testKit } from "../w26vykres/testkit";
import { setBigSolids } from "../w27velky/parts";
import { mendRuns, specks, thinLine } from "./whole-edges";

const size = (a: number, b: number) => (b - a) * 100;
describe("MO28-58 celé hrany", () => {
  it("nulová a osamocená drobná čára zmizí, drobná hranka obrysu zůstane", () => {
    const l: Vec2[][] = [[[0, 0], [100, 0]], [[50, 20], [50, 20]], [[30, 30], [30.05, 30]], [[100, 0], [100, 0.05]], [[100, 0.05], [0, 0.05]]];
    expect([...specks(l, 0.1)]).toEqual([1, 2]);
  });
  it("krátký zbytek obrysu, který končí volně v ploše, zmizí; hranka mezi dvěma čarami a díra zůstanou", () => {
    const edge: Vec2[] = [[0, 0], [100, 0]];
    const l: Vec2[][] = [edge, [[50, 0], [50, 1.2]], [[60, 0], [60, 1.2]], [[55, 1.2], [70, 1.2]], [[20, 5], [21, 5], [20.5, 6], [20, 5]], [[80, 0], [80, 30]]];
    expect([...specks(l, 0.1, [])]).toEqual([1]);
    expect([...specks(l, 0.1, [[[50, 0.6], [50, 1.2]]])]).toEqual([1]); // úsek téže čáry
    // zbytek končící na oblouku z ostatních čar průmětu volný není; bez nich se nerozhoduje
    expect([...specks(l, 0.1, [[[45, 1.2], [52, 1.2]]])]).toEqual([]);
    expect([...specks(l, 0.1)]).toEqual([]);
  });
  it("mihotání se srovná, skutečná mezera i samostatný úsek zůstanou", () => {
    expect(mendRuns([[0, 0.3], [0.301, 0.5], [0.502, 1]], 1, size, 0.5)).toEqual([[0, 1]]);
    expect(mendRuns([[0, 0.3], [0.4, 0.401], [0.6, 1]], 1, size, 0.5)).toEqual([[0, 0.3], [0.6, 1]]);
    expect(mendRuns([[0.2, 0.202]], 1, size, 0.5)).toEqual([]);
    expect(mendRuns([[0, 1]], 1, () => 0.1, 0.5)).toEqual([[0, 1]]);
  });

  it("uzavřený obrys zůstane po zjednodušení uzavřený", () => {
    // čelo příruby v řezu: poslední hrana (vnější Ø) na listu sestavy chyběla
    const l: Vec2[] = [[0, 520], [0, 512], [0, 505.5], [14, 505.5], [14, 520], [0, 520]];
    expect(thinLine(l, 0.05)).toEqual([[0, 520], [0, 505.5], [14, 505.5], [14, 520], [0, 520]]);
    expect(thinLine([[0, 0], [5, 0.01], [10, 0], [10, 9]], 0.05)).toEqual([[0, 0], [10, 0], [10, 9]]);
  });

  it("zkroucené lopatky kola: v čelním pohledu není tečka ani osamocená čárka", async () => {
    setBigSolids(3);
    const run = await testKit();
    // vymyšlená lopatka: nakloněná patka a list ze tří natočených křivkových profilů
    const foil = [[-20, 4], [-12, 9], [0, 11], [11, 7], [19, 0], [22, -7], [18, -6], [9, 1], [0, 4], [-11, 5], [-19, 1]];
    const cut = (z: number, deg: number, k: number) => `skica XY odsazení ${z}: spline ${foil.map(([x, y]) => [x * Math.cos((deg * Math.PI) / 180) - y * Math.sin((deg * Math.PI) / 180), x * Math.sin((deg * Math.PI) / 180) + y * Math.cos((deg * Math.PI) / 180)].map((q) => (q * k).toFixed(3)).join(" ")).join(" ")} uzavřít`;
    const { doc } = await run(["skica počátek 0 0 0 normála 0 -0.9986295 0.0523360 osax 1 0 0: čára -26 150 26 150 26 156 -26 156 uzavřít", "rotovat 6 osa X", cut(154.5, -10, 1), cut(195, -28, 0.95), cut(235, -44, 0.85), 'šablonovat "Skica 2" "Skica 3" "Skica 4"']);
    const blade = (await shapeOfDoc(doc))!.clone() as r.Shape3D;
    const ring = r.makeCylinder(152, 80, [-40, 0, 0], [1, 0, 0]).cut(r.makeCylinder(120, 80, [-40, 0, 0], [1, 0, 0]) as r.Shape3D) as r.Shape3D;
    const at = (q: r.Shape3D, a: number) => placed(q, { position: [0, 0, 0], rotation: [a, 0, 0] } as Placement);
    const wheel = r.makeCompound([at(ring, 0), ...Array.from({ length: 36 }, (_, i) => at(blade, i * 10))] as never) as unknown as r.Shape3D;
    const v = projectView(wheel, "left", { d: [-1, 0, 0], x: [0, -1, 0] }, false);
    setBigSolids(null);
    const lines = v.polys.filter((l) => l.layer === "visible").map((l) => l.pts);
    expect(lines.length).toBeGreaterThan(36 * 3);
    const dot = Math.hypot(80, 620, 620) / 4000;
    expect([...specks(lines, dot)]).toEqual([]);
    // co drobného zbude (navazující hrany obrysu), má každá lopatka stejné
    const L = (l: Vec2[]) => l.slice(1).reduce((n, q, i) => n + Math.hypot(q[0] - l[i][0], q[1] - l[i][1]), 0);
    expect(lines.filter((l) => L(l) < 3 * dot).length % 36).toBe(0);
  }, 120_000);
});
beforeAll(async () => void (await testKit()), 120_000);
