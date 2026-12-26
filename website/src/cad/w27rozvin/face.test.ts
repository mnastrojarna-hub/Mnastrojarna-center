/** RZ27-04 – rozvin plochy modelu: rovina, válec, kužel přesně i s otvory; koule nikdy „přesně“; trubka z více ploch se rozřízne */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { parseAgentText } from "../agent";
import { emptyDoc, type CadDoc } from "../types";
import { unrollData } from "./face-kernel";
import { faceReport, unrollFaces } from "./face-flat";
import { buildDoc } from "../build";
import { curvePoints, polyLen2 } from "./geom";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({ locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"), print: () => undefined, printErr: () => undefined });
  r.setOC(oc as never);
}, 60_000);

function doc(text: string): CadDoc {
  const p = parseAgentText(text);
  expect(p.errors).toEqual([]);
  const d = emptyDoc("T");
  for (const o of p.ops) if (o.k === "feature") d.features.push(o.feature);
  return d;
}
const facesOf = async (d: CadDoc, type: string, pick: (f: r.Face) => boolean = () => true) => {
  const b = (await buildDoc(d)).body!;
  return b.faces.map((f, i) => [f, i] as const).filter(([f]) => f.geomType === type && pick(f)).map(([, i]) => i);
};
const run = async (d: CadDoc, f: number[], o = {}) => {
  const data = await unrollData(d, f);
  return { data, u: unrollFaces(data, o) };
};

describe("rozvin plochy modelu", () => {
  it("válec s příčnou dírou: obdélník π·D × h, otvor je oválný a plocha sedí s modelem", async () => {
    const d = doc("válec 100 80\ndíra 30 osa X v 0 0 40");
    const f = await facesOf(d, "CYLINDRE", (x) => r.measureArea(x) > 15000);
    expect(f.length).toBe(1);
    const { data, u } = await run(d, f);
    const p = u.parts[0];
    expect(p.exact).toBe(true);
    expect([p.w, p.h].map((v) => Number(v.toFixed(2)))).toEqual([314.16, 80]);
    expect(p.holes.length).toBeGreaterThanOrEqual(1);
    expect(Math.abs(p.area / data.faces[0].area - 1)).toBeLessThan(2e-4);
    // plech 2 mm, plocha je vnější: neutrální poloměr 49
    const n = (await run(d, f, { t: 2 })).u.parts[0];
    expect(n.w).toBeCloseTo(2 * Math.PI * 49, 2);
  });
  it("vnitřní válcová plocha: neutrální osa ven o K·t", async () => {
    const d = doc("kvádr 100 100 40\ndíra 60 v 50 50 40");
    const f = await facesOf(d, "CYLINDRE");
    const { u } = await run(d, f, { t: 3, k: 0.4 });
    expect(u.parts[0].w).toBeCloseTo(2 * Math.PI * (30 + 1.2), 2);
  });
  it("kužel z modelu = výseč; stejný rozvin jako tvar Kužel na neutrální ose", async () => {
    const d = doc("kužel 400 200 300");
    const f = await facesOf(d, "CONE");
    const { data, u } = await run(d, f);
    const s = Math.hypot(100, 300);
    expect(u.parts[0].exact).toBe(true);
    expect(Math.abs(u.parts[0].area - Math.PI * 300 * s)).toBeLessThan(30);
    expect(Math.abs(data.faces[0].area - Math.PI * 300 * s)).toBeLessThan(1);
    const { develop } = await import("./develop");
    const { defaults } = await import("./spec");
    const dv = develop({ ...defaults("kuzel"), d1: 400, d2: 200, h: 300, t: 4, k: 0.4 });
    const n = (await run(d, f, { t: 4, k: 0.4 })).u.parts[0];
    expect(polyLen2(curvePoints(n.cut)) / polyLen2(dv.parts[0].poly)).toBeCloseTo(1, 4);
  });
  it("rovina s dírami: obrys a kruhové otvory zůstanou", async () => {
    const d = doc("kvádr 100 60 5\ndíra 10 v 30 30 5\ndíra 12 v 70 30 5");
    const f = await facesOf(d, "PLANE", (x) => r.measureArea(x) > 5000);
    const { u } = await run(d, [f[0]]);
    expect(u.parts[0].holes.length).toBe(2);
    expect(u.parts[0].area).toBeCloseTo(6000 - Math.PI * 25 - Math.PI * 36, 0);
  });
  it("polokoule: přibližný rozvin s nataženým i stlačeným plechem, nikdy přesný", async () => {
    const d = doc("koule 200\nkvádr 300 300 300 v -150 -150 -300 odebrat");
    const f = await facesOf(d, "SPHERE");
    const t0 = performance.now();
    const { u } = await run(d, f);
    const p = u.parts[0];
    if (process.env.RZ_LOG) console.log("trojúhelníků", p.map!.tri.length, Math.round(performance.now() - t0), "ms", p.stretch, p.compress, p.w, p.h);
    expect(performance.now() - t0).toBeLessThan(40000);
    expect(p.exact || p.developable).toBe(false);
    expect(p.stretch).toBeGreaterThan(0.05);
    // polokoule R 100 bez řezu: kruh; stejná plocha dá R = √2·100, zploštění s nejmenším natažením vyjde blízko
    expect(p.w / p.h).toBeCloseTo(1, 1);
    expect(Math.abs(p.w / 2 - 141)).toBeLessThan(5);
    // nezávisle: osově souměrná úloha řešená jako obyčejná diferenciální rovnice (min ∫[(r′−1)² + (r/sin θ−1)²] sin θ dθ)
    // dá průměr 277,25 mm, natažení uprostřed 18,1 % a stlačení na okraji 27,9 %
    expect(Math.abs(p.w - 277.25)).toBeLessThan(1);
    expect(Math.abs(p.stretch - 0.181)).toBeLessThan(0.03);
    expect(Math.abs(p.compress - 0.279)).toBeLessThan(0.03);
    expect(p.map!.tri.length).toBe(p.map!.strain.length);
    expect(faceReport(u).join("\n")).toMatch(/PŘIBLIŽNÝ/);
    expect(u.warnings.join()).toMatch(/natáhnout/);
  }, 60000);
  it("zaoblený roh plechu z více ploch: rovina + válec + rovina dá délku podle vzorce, téměř bez natažení", async () => {
    const d = doc("skica XY: obdélník 80 60\nvysunout 100");
    const sk = d.features.find((f) => f.type === "sketch")!;
    if (sk.type === "sketch") sk.entities = [{ id: "e1", type: "rect", cx: 40, cy: 30, w: 80, h: 60, r: 20, angle: 0 }];
    for (const f of d.features) if (f.type === "extrude") f.sketchId = sk.id;
    const b = (await buildDoc(d)).body!;
    const [side] = b.faces.map((f, i) => ({ f, i })).filter(({ f }) => f.geomType === "PLANE" && f.normalAt().x > 0.9);
    const front = b.faces.map((f, i) => ({ f, i })).filter(({ f }) => f.geomType === "PLANE" && f.normalAt().y > 0.9)[0];
    const cyl = b.faces.map((f, i) => ({ f, i })).filter(({ f }) => f.geomType === "CYLINDRE" && f.center.x > 40 && f.center.y > 30)[0];
    const { u } = await run(d, [side.i, cyl.i, front.i]);
    expect(u.parts.length).toBe(1);
    const p = u.parts[0];
    expect(p.developable).toBe(true);
    expect(Math.max(p.w, p.h)).toBeCloseTo(Math.max(100, 20 + 40 + 10 * Math.PI), 0);
    expect(p.area).toBeCloseTo(100 * (20 + 40 + 10 * Math.PI), -2);
    // celý obvod dokola: uzavřený pás se rozřízne
    const ring = b.faces.map((f, i) => ({ f, i })).filter(({ f }) => Math.abs(f.normalAt().z) < 0.1).map((x) => x.i);
    const o = (await run(d, ring)).u;
    expect(o.parts[0].developable).toBe(true);
    expect(Math.max(o.parts[0].w, o.parts[0].h)).toBeCloseTo(2 * 40 + 2 * 20 + 2 * Math.PI * 20, 0);
    expect(o.notes.join()).toMatch(/rozříznutý/);
  }, 60000);
  it("nesmysl: plocha mimo model", async () => {
    await expect(unrollData(doc("kvádr 10 10 10"), [99])).rejects.toThrow(/F100/);
  });
});
