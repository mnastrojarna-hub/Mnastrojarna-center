/** TR28 – jádro: průřezy, konce a díry proti ručně spočtenému objemu a proti rozvinu. */
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import { realKernel } from "../w26drobnosti/real-run";
import { sectionArea } from "./section";
import { tubeSolid } from "./solid";
import { tubeSpec } from "./spec";
import { cutHeight } from "./ends";

const L = "0 0 0; 0 0 200; 200 0 200";
const build = (d: Record<string, unknown>) => {
  const spec = tubeSpec({ radius: 90, path: L, ...d });
  const s = tubeSolid(spec);
  return { spec, s, V: r.measureVolume(s), ok: new (r.getOC().BRepCheck_Analyzer)(s.wrapped, true).IsValid(), box: s.boundingBox.bounds };
};
const LEN = 110 + 110 + 45 * Math.PI;
beforeAll(async () => void (await realKernel()), 120000);

describe("TR28-01 průřezy", () => {
  it.each([
    ["kruh", { outer: 30, inner: 26 }, (Math.PI / 4) * (900 - 676)],
    ["čtverec", { shape: "square", w: 30, t: 2 }, 900 - 676],
    ["obdélník s rohem", { shape: "rect", w: 40, h: 20, t: 2, rc: 5 }, 800 - (4 - Math.PI) * 25 - (36 * 16 - (4 - Math.PI) * 9)],
    ["ovál", { shape: "oval", w: 40, h: 20, t: 1.5 }, 20 * 20 + Math.PI * 100 - (20 * 17 + Math.PI * 8.5 ** 2)],
    ["plná tyč čtyřhran", { shape: "square", w: 20, t: 0 }, 400],
  ])("%s: objem = plocha řezu × délka osy", (_n, d, A) => {
    const x = build(d);
    expect(sectionArea(x.spec.sec)).toBeCloseTo(A, 6);
    expect(x.ok).toBe(true);
    expect(x.V / (A * LEN)).toBeCloseTo(1, 5);
  });
  it("obdélník: šířka leží v ose prvního ohybu, natočení 90° ji přehodí", () => {
    const w = (roll: number) => { const b = build({ shape: "rect", w: 40, h: 20, t: 2, roll }).box; return b[1][1] - b[0][1]; };
    expect(w(0)).toBeCloseTo(40, 1);
    expect(w(90)).toBeCloseTo(20, 1);
  });
});
describe("TR28-05 konce", () => {
  const S = { path: "0 0 0; 0 0 200", outer: 30, inner: 26 };
  const A = (Math.PI / 4) * (900 - 676);
  it("šikmý řez 45°: objem beze změny, špička o poloměr dál", () => {
    const x = build({ ...S, bEnd: "miter", bAng: 45 });
    expect(x.ok).toBe(true);
    expect(x.V / (A * 200)).toBeCloseTo(1, 5);
    expect(x.box[1][2]).toBeCloseTo(215, 1);
  });
  it.each([[90, 0, 48], [60, 0, 48], [45, 5, 60], [90, 0, 30], [120, -8, 60]])("sedlo %s° mimo osu %s na Ø%s: hrana tělesa leží na vzorci rozvinu a na hlavní trubce", (ax, off, D) => {
    for (const side of ["a", "b"] as const) {
      const x = build({ ...S, [`${side}End`]: "cope", [`${side}D`]: D, [`${side}Ax`]: ax, [`${side}Off`]: off, [`${side}Rot`]: 30 });
      expect(x.ok).toBe(true);
      const f = cutHeight(x.spec.ends[side])!;
      let n = 0;
      let worst = 0;
      for (const e of x.s.edges.filter((q) => q.geomType !== "LINE")) for (let i = 0; i <= 8; i++) {
        const p = e.pointAt(i / 8);
        if (Math.abs(Math.hypot(p.x, p.y) - 15) > 1e-4 || (side === "b" ? p.z < 100 : p.z > 100)) continue;
        // rovná trubka podél Z: šířka u = X, v = Y
        worst = Math.max(worst, Math.abs((side === "b" ? p.z - 200 : -p.z) - f(p.x, p.y)));
        n++;
      }
      expect(n).toBeGreaterThan(8);
      expect(worst).toBeLessThan(1e-3);
    }
  });
  it.each([
    ["rozšíření", { bEnd: "swage", bD: 36, bLen: 25, bTr: 15 }, 36],
    ["zúžení", { bEnd: "swage", bD: 20, bLen: 25, bTr: 15 }, 30],
    ["lem", { bEnd: "flange", bD: 50 }, 50],
    ["drážka", { bEnd: "bead", bLen: 10, bT: 2 }, 34],
    ["víčko", { bEnd: "cap", bT: 3 }, 30],
  ])("%s: platné jedno těleso, správný největší průměr i délka", (_n, d, max) => {
    const x = build({ ...S, ...d });
    expect(x.ok).toBe(true);
    expect(x.s.boundingBox.bounds[1][2]).toBeCloseTo(200, 1);
    expect(x.box[1][0] - x.box[0][0]).toBeCloseTo(max, 0);
    expect([...r.iterTopo(x.s.wrapped, "solid")].length).toBe(1);
  });
  it.each([[0], [12]])("zploštění na %s: platné těleso s obvodem původní trubky", (T) => {
    const x = build({ ...S, bEnd: "press", bLen: 30, bTr: 30, bT: T });
    const t = T || 4;
    expect(x.ok).toBe(true);
    expect([...r.iterTopo(x.s.wrapped, "solid")].length).toBe(1);
    expect(x.box[1][0]).toBeCloseTo((t + (Math.PI * (30 - t)) / 2) / 2, 1);
  });
  it("víčko: objem = trubka bez 3 mm + plný kotouč", () => {
    expect(build({ ...S, bEnd: "cap", bT: 3 }).V).toBeCloseTo(A * 197 + (Math.PI / 4) * 900 * 3, 0);
  });
});
