/** RZ27-06 – těleso tvaru: platné, správný objem (nezávislý výpočet) a rozměry; rozvin × tloušťka odpovídá objemu */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { develop } from "./develop";
import { exactCheck } from "../check";
import { buildSolid } from "./solid";
import { clean, defaults, type ShapeId } from "./spec";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 60_000);

const valid = (s: r.Shape3D) => new (r.getOC() as any).BRepCheck_Analyzer(s.wrapped, true, false).IsValid(); // eslint-disable-line @typescript-eslint/no-explicit-any

const CASES: [ShapeId, Record<string, unknown>][] = [
  ["valec", {}], ["valec", { cut: 35, cut2: -10 }], ["kuzel", {}], ["kuzel", { d2: 0 }], ["kuzel", { d1: 0, d2: 300 }], ["trychtyr", {}],
  ["vystredny", {}], ["vystredny", { d2: 0, e: 300 }], ["ctverec", {}], ["ctverec", { a: 150, b: 200, d: 300, e: 80, ey: -40 }], ["ctverec", { r: 40 }],
  ["prechod", {}], ["prechod", { p1: "poly", n1: 6, p2: "ellipse", a2: 260, b2: 120, cut: 15 }], ["prechod", { p1: "rect", p2: "rect", rot2: 45 }],
  ["koleno", {}], ["koleno", { seg: 2, ang: 60, h2: 50, rs: 120 }], ["odbocka", {}], ["odbocka", { ang: 50, h: 420, l: 900, e: 20 }], ["odbocka", { d1: 200, d2: 200 }],
  ["kalhoty", {}], ["kalhoty", { d1: 160, d2: 110, a: 280, h: 300 }], ["koule", {}], ["koule", { c1: 80, c2: 120 }], ["vaza", {}], ["vaza", { curve: "line" }],
];
describe("těleso", () => {
  it.each(CASES)("%s %o", async (s, o) => {
    const data = { ...defaults(s), t: 2, k: 0.5, ref: "outer", ...o };
    const t0 = performance.now();
    const body = await buildSolid(clean(data));
    const ms = performance.now() - t0;
    const vol = r.measureVolume(body);
    expect(valid(body), "platné těleso").toBe(true);
    // export STEP těleso znovu ověřuje v přísném režimu (hrany po celé délce, ne jen v bodech)
    const ex = exactCheck(body as never);
    expect(ex.valid, `přísná kontrola: ${JSON.stringify(ex).slice(0, 300)}`).toBe(true);
    expect((body as unknown as { solids?: unknown[] }).solids?.length ?? 1).toBe(1);
    // objem = plocha neutrální (střední) plochy × tloušťka; u spojů trubek a rohů zbývá jen zlomek
    const dv = develop(s === "koule" || s === "vaza" ? { ...data, method: "band", n: s === "koule" ? 40 : 0, tol: 0.05 } : data);
    const A = dv.parts.reduce((x, p) => x + p.area * p.count, 0);
    expect(Math.abs(vol / (A * 2) - 1), `objem ${vol} / ${A * 2}, ${Math.round(ms)} ms, ${body.faces.length} ploch`).toBeLessThan(0.006);
    expect(ms).toBeLessThan(8000);
    if (process.env.RZ_LOG) console.log(s, JSON.stringify(o), "ploch", body.faces.length, Math.round(ms), "ms", (vol / (A * 2)).toFixed(5));
  }, 30000);
});
