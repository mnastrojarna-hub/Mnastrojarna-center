/** RZ27-06 – výstupy pro dílnu: DXF se přečte zpět se stejnými rozměry a vrstvami, PDF je v měřítku 1:1, listy na sebe navazují */
import { describe, expect, it } from "vitest";
import type { DPolyline, Vec2 } from "../draft/model";
import { draftFromFile } from "../draft/io/files";
import { pagesToPdf, pdfStreams } from "../draft/layout/pdf";
import { develop } from "./develop";
import { patternDxf, patternModel, patternOf, patternPages, patternSvg, tiling, TILE } from "./draft";
import { box2, curvePoints, polyArea, polyLen2 } from "./geom";
import { defaults, SHAPES, type ShapeId } from "./spec";

const pat = (s: ShapeId, o: Record<string, unknown> = {}) => patternOf(develop({ ...defaults(s), ...o }), `Zkouška ${s}`);
const poly = (e: DPolyline): Vec2[] => curvePoints({ pts: e.closed ? [...e.pts, e.pts[0]] : e.pts, bulges: e.bulges ?? e.pts.map(() => 0) }, 0.02);

describe("DXF", () => {
  it.each([...SHAPES])("%s: zpětné přečtení – obrys, plocha, vrstvy, počet dílů a otvorů", async (s) => {
    const pt = pat(s, { seam: "lap" });
    const { data, warnings } = await patternDxf(pt);
    expect(warnings).toEqual([]);
    const { model } = draftFromFile("r.dxf", data);
    const cut = model.entities.filter((e): e is DPolyline => e.type === "polyline" && e.layer === "OBRYS");
    expect(cut.length).toBe(pt.parts.reduce((n, p) => n + 1 + p.holes.length, 0));
    expect(cut.every((e) => e.closed)).toBe(true);
    const want = pt.parts.flatMap((p) => [p.cut, ...p.holes]);
    cut.forEach((e, i) => {
      const [a, b] = [poly(e), curvePoints(want[i], 0.02)];
      expect(polyLen2(a)).toBeCloseTo(polyLen2(b), 1);
      expect(Math.abs(polyArea(a))).toBeCloseTo(Math.abs(polyArea(b)), 0);
      const [p, q] = [box2(a), box2(b)];
      expect(p[1][0] - p[0][0]).toBeCloseTo(q[1][0] - q[0][0], 3);
    });
    const names = new Set(model.entities.map((e) => e.layer));
    for (const n of names) expect(["OBRYS", "STACENI", "OHYBY", "SEV", "TEXT", "KOTY", "0"]).toContain(n);
    expect(names.has("SEV")).toBe(true);
    expect(names.has("KOTY")).toBe(true);
  });
  it("díly se na výkresu nepřekrývají", () => {
    for (const s of SHAPES) {
      const { placed } = patternModel(pat(s));
      for (let i = 0; i < placed.length; i++)
        for (let j = i + 1; j < placed.length; j++) {
          const [a, b] = [placed[i].box, placed[j].box];
          expect(a[1][0] < b[0][0] || b[1][0] < a[0][0] || a[1][1] < b[0][1] || b[1][1] < a[0][1], `${s} ${i}/${j}`).toBe(true);
        }
    }
  });
});

describe("PDF 1:1", () => {
  it("obrys je na papíře jedna souvislá čára bez falešných spojnic", () => {
    for (const s of SHAPES)
      for (const p of patternPages(pat(s), "A0")) {
        const cut = p.items.filter((i) => i.k === "stroke" && i.cmds.at(-1)!.k === "Z");
        expect(cut.length, s).toBeGreaterThan(0);
        for (const c of cut) if (c.k === "stroke") expect(c.cmds.filter((q) => q.k === "M").length, s).toBe(1);
      }
  });
  it("čáry ve stránkách mají skutečnou délku a stránka rozměr papíru; přečteno z hotového PDF", async () => {
    // válec Ø 50 × 60 se vejde na jeden list na šířku
    const pt = pat("valec", { d: 50, h: 60, t: 1, ref: "mid" });
    const pg = patternPages(pt, "A4");
    expect(pg.length).toBe(2);
    const data = await pagesToPdf(pg, { compress: false });
    const txt = new TextDecoder("latin1").decode(data);
    const mb = [...txt.matchAll(/\/MediaBox\s*\[\s*([\d.\s]+)\]/g)].map((m) => m[1].trim().split(/\s+/).map(Number));
    expect(mb.some((b) => Math.abs(b[2] - (210 * 72) / 25.4) < 0.1 || Math.abs(b[3] - (210 * 72) / 25.4) < 0.1)).toBe(true);
    // obrys v obsahu stránky 2: nejdelší vodorovná úsečka = rozvinutý obvod π·50, svislá = výška 60 (body PDF → mm)
    const seg = [...pdfStreams(data)[1].matchAll(/([-\d.]+) ([-\d.]+) m\s+([-\d.]+) ([-\d.]+) l/g)].map((m) => m.slice(1).map(Number));
    // obsah stránky je v mm (matice 72/25,4)
    expect(pdfStreams(data)[1]).toContain("2.834646 0 0 2.834646 0 0 cm");
    const has = (dx: number, dy: number) => seg.some((q) => Math.abs(Math.abs(q[2] - q[0]) - dx) < 0.002 && Math.abs(Math.abs(q[3] - q[1]) - dy) < 0.002);
    expect(has(Math.PI * 50, 0), "obvod").toBe(true);
    expect(has(100, 0), "kontrolní úsečka").toBe(true);
  });
  it("velký díl po listech: každý bod obrysu je na některém listu, sousední listy se překrývají o 10 mm, značky sedí", () => {
    const pt = pat("kuzel");
    const poly = curvePoints(pt.parts[0].cut, 0.05);
    const t = tiling(poly, "A3");
    expect(t.pages.length).toBeGreaterThan(2);
    for (const [x, y] of poly) expect(t.pages.some(({ r, c }) => x >= t.x0 + c * (t.w - TILE.overlap) && x <= t.x0 + c * (t.w - TILE.overlap) + t.w && y >= t.y0 + r * (t.h - TILE.overlap) && y <= t.y0 + r * (t.h - TILE.overlap) + t.h)).toBe(true);
    const pg = patternPages(pt, "A3");
    expect(pg.length).toBe(1 + t.pages.length);
    for (const p of pg.slice(1)) expect(p.scale).toBeCloseTo(1, 9);
    expect(pg[0].scale).toBeLessThan(1);
  });
  it("moc listů = rada, neznámý papír = chyba", () => {
    expect(() => patternPages(pat("valec", { d: 3000, h: 3000 }), "A4")).toThrow(/listů/);
    expect(() => patternPages(pat("valec"), "B7")).toThrow(/Neznámý formát/);
  });
});
it("SVG 1:1 v mm", async () => {
  const s = await patternSvg(pat("ctverec"));
  const m = /width="([\d.]+)mm" height="([\d.]+)mm" viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(s)!;
  expect(m[1]).toBe(m[3]);
  expect(m[2]).toBe(m[4]);
});
