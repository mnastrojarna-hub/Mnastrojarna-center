/**
 * Vlna 24, kolo 2 (stopa x1) – regresní testy anotací 2D editoru (šrafy, kóty, text). Neutrální geometrie.
 */
import { describe, expect, it } from "vitest";
import "../index";
import { hatchLines, hatchSegments } from "./patterns";
import type { DHatch } from "./types";

const sq = (pattern: string): DHatch => ({ id: "h", layer: "0", type: "hatch", pattern, scale: 1, angle: 0, loops: [{ pts: [[0, 0], [50, 0], [50, 50], [0, 50]], outer: true }] }) as unknown as DHatch;
const key = (segs: [number[], number[]][]) => segs.map(([a, b]) => `${a[0].toFixed(3)},${a[1].toFixed(3)}-${b[0].toFixed(3)},${b[1].toFixed(3)}`).sort().join(";");

describe("B68 – ZIGZAG se nekreslí jako SQUARE", () => {
  it("úsečky ZIGZAG a SQUARE se liší; řádky ZIGZAG jsou posunuté o půl periody", () => {
    const z = sq("ZIGZAG");
    const s = sq("SQUARE");
    const zs = hatchSegments(z, hatchLines(z, true)!).segs;
    const ss = hatchSegments(s, hatchLines(s, true)!).segs;
    expect(key(zs)).not.toBe(key(ss));
    // ZIGZAG: vodorovné čárky v řadě y = 3,175 začínají v x = 3,175 (posun 1/8" podél čáry), ne v x = 0
    const row = zs.filter(([a, b]) => Math.abs(a[1] - 3.175) < 1e-6 && Math.abs(b[1] - 3.175) < 1e-6).map(([a]) => a[0]).sort((p, q) => p - q);
    expect(row[0]).toBeCloseTo(3.175, 6);
  });
});

import { layoutMText, parseMText } from "./mtext";
import { dimensionGeometry } from "./dimgeom";
import { newDraftModel } from "../doc";
import type { DraftModel } from "../model";
import type { DDimension } from "./types";

const dimModel = (st: Record<string, unknown>): DraftModel => {
  const b = newDraftModel({ units: "mm" });
  return { ...b, dimStyles: [{ name: "T", ...st } as never], vars: { ...b.vars, dimstyle: "T" } };
};
const dimText = (m: DraftModel, o: Partial<DDimension> = {}) => {
  const e = { id: "d", layer: "0", type: "dimension", kind: "linear", p1: [0, 0], p2: [80, 0], line: [40, 20], rot: 0, style: "T", ...o } as DDimension;
  const g = dimensionGeometry(e, { model: m });
  return { g, mt: g.parts.find((p) => p.type === "mtext") as unknown as { s: string; h: number; p: number[]; rot: number } };
};
type Box = { x0: number; x1: number; y0: number; y1: number; s: string };
const boxes = (s: string, h: number): Box[] => {
  const lay = layoutMText(parseMText(s, { h, fontName: "Arial", wf: 1, oblique: 0 }), { width: 0, attach: 5, baseH: h });
  return lay.glyphs.map((g) => ({ x0: g.x, x1: g.x + g.w, y0: g.y, y1: g.y + g.st.h, s: g.s }));
};
const overlap = (a: Box, b: Box) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 1e-9 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 1e-9;

describe("B63 / E6 – skládaná tolerance a mezní rozměry se nepřekrývají", () => {
  const base = { dimlfac: 2, dimtxt: 3.5, dimscale: 1.5, dimtdec: 3, dimdec: 3, dimtfac: 0.7, dimtp: 0.2, dimtm: 0.1 };
  for (const [name, st] of [
    ["tolerance +0,2/−0,1", { ...base, dimtol: true }],
    ["mezní rozměry", { ...base, dimlim: true }],
    ["E6: +0,10/0, DIMTFAC 1", { dimtxt: 2.5, dimtol: true, dimtp: 0.1, dimtm: 0, dimtfac: 1 }],
  ] as const)
    it(name, () => {
      const { mt } = dimText(dimModel(st));
      const bs = boxes(mt.s, mt.h);
      expect(bs.length).toBeGreaterThanOrEqual(2);
      for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) expect(overlap(bs[i], bs[j]), `${bs[i].s} × ${bs[j].s}`).toBe(false);
    });
});

describe("B65 – DIMJUST 3/4 a DIMTAD 2", () => {
  it("DIMJUST 3 / 4: text nad první / druhou vynášecí čarou (ne uprostřed), podél ní", () => {
    const c = dimText(dimModel({ dimjust: 0 })).mt.p;
    const t3 = dimText(dimModel({ dimjust: 3 })).mt;
    const t4 = dimText(dimModel({ dimjust: 4 })).mt;
    expect(Math.abs(t3.p[0] - 0)).toBeLessThan(5);
    expect(Math.abs(t4.p[0] - 80)).toBeLessThan(5);
    expect(t3.p[1]).toBeGreaterThan(20);
    expect(t3.rot % 180).toBeCloseTo(90, 6);
    expect(t3.p).not.toEqual(c);
  });
  it("DIMTAD 2: kótovací čára pod definičními body → text pod čarou; nad nimi → nad čarou", () => {
    const below = dimText(dimModel({ dimtad: 2 }), { p1: [0, 158.84], p2: [80, 158.84], line: [40, 80] }).mt;
    expect(below.p[1]).toBeLessThan(80);
    const above = dimText(dimModel({ dimtad: 2 }), { line: [40, 20] }).mt;
    expect(above.p[1]).toBeGreaterThan(20);
  });
});

describe("B66 – text kóty vně vynášecích čar se řídí DIMTOH, uvnitř DIMTIH", () => {
  const o = { kind: "linear", p1: [0, 0], p2: [60, 34.641], line: [20, 60], rot: 30, textPos: [220, 250] } as Partial<DDimension>;
  for (const [tih, toh, horiz] of [[false, false, false], [false, true, true], [true, false, false], [true, true, true]] as const)
    it(`DIMTIH ${+tih}, DIMTOH ${+toh} → ${horiz ? "vodorovně" : "podél čáry"}`, () => {
      const r = dimText(dimModel({ dimtih: tih, dimtoh: toh }), o).mt.rot;
      if (horiz) expect(r % 360).toBeCloseTo(0, 6);
      else expect(r).toBeCloseTo(30, 6);
    });
});
