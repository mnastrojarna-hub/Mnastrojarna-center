/**
 * R19 / R18c (vlna 24, kolo 3): kontrola hotového výstupu – export listu se přečte ZPĚT (PDF, DXF, DWG, SVG) a porovná
 * s listem: počty kót, šipek, značek, textů a tabulek, oříznutí mimo list, překryvy textů kót. Poškozený soubor = ✗.
 * Neutrální geometrie (deska z drawing-fixture.ts).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { withAnnotations, type DrawingResult } from "./drawing";
import { drawingFile, drawingFileSheets } from "./drawing-export";
import { fixtureCompute, plateDoc } from "./drawing-fixture";
import { isArrow, verifyDrawingOutput } from "./drawing-outcheck";
import { readDxfPage, readPdfPages, readSvgPage } from "./drawing-readback";
import { setHostAssets } from "./host-assets";
import type { DrawingAnnotation, Vec2 } from "./types";

const fonts = join(__dirname, "../../public/fonts");
beforeAll(() => {
  setHostAssets({ font: async (n) => new Uint8Array(readFileSync(join(fonts, n))).buffer });
});

let id = 0;
const dim = (view: string, kind: "horizontal" | "vertical", a: Vec2, b: Vec2, offset: number, extra: Partial<DrawingAnnotation> = {}): DrawingAnnotation =>
  ({ id: `a${++id}`, view, type: "dim", kind, a, b, offset, ...extra }) as DrawingAnnotation;

/** 12 lineárních kót (přední a horní pohled desky 100 × 60 × 20), drsnost a základna */
function twelve(): DrawingAnnotation[] {
  id = 0;
  return [
    dim("front", "horizontal", [-50, 0], [50, 0], 8),
    dim("front", "horizontal", [-50, 0], [-20, 0], 16),
    dim("front", "horizontal", [20, 0], [50, 0], 16),
    dim("front", "vertical", [50, 0], [50, -20], 8),
    dim("front", "vertical", [-50, 0], [-50, -20], 8),
    dim("top", "horizontal", [-50, -30], [50, -30], 10),
    dim("top", "horizontal", [-50, -30], [0, -30], 20),
    dim("top", "vertical", [50, 30], [50, -30], 10),
    dim("top", "vertical", [-50, 30], [-50, -30], 10),
    dim("top", "vertical", [50, 30], [50, 0], 22),
    dim("top", "horizontal", [0, 30], [50, 30], 10),
    dim("top", "horizontal", [-50, 30], [-20, 30], 10),
    { id: "r1", view: "top", type: "roughness", at: [30, 10], ra: "Ra 1,6" } as DrawingAnnotation,
    { id: "d1", view: "front", type: "datum", at: [0, -20], label: "A" } as DrawingAnnotation,
  ];
}

async function sheet(anns: DrawingAnnotation[]): Promise<DrawingResult> {
  const res = await fixtureCompute(plateDoc(), { name: "Deska", material: "Ocel" }, { dimensions: "none" });
  return withAnnotations(res, anns);
}

describe("R19 – zpětné čtení exportu", () => {
  it("list s 12 kótami: PDF i DXF (a DWG, SVG) najdou 12 kót a 24 šipek, drsnost, základnu, texty a razítko", async () => {
    const out = await sheet(twelve());
    expect(out.polys.filter((p) => p.fill && isArrow(p.pts))).toHaveLength(24);
    for (const fmt of ["pdf", "dxf", "dwg", "svg"] as const) {
      const f = await drawingFile(out, fmt, { base: "t", title: "Deska" });
      const r = await verifyDrawingOutput([{ out, name: "List 1" }], fmt, f.data);
      expect(r.errors, fmt).toEqual([]);
      expect(r.state, fmt).toBe("ok");
      const c = r.sheets[0].counts;
      expect(c.dims, fmt).toEqual({ exp: 12, got: 12 });
      expect(c.arrows, fmt).toEqual({ exp: 24, got: 24 });
      expect(c.roughness, fmt).toEqual({ exp: 1, got: 1 });
      expect(c.datums, fmt).toEqual({ exp: 1, got: 1 });
      expect(c.texts.got, fmt).toBe(c.texts.exp);
      expect(r.line, fmt).toMatch(/ověřeno zpětným čtením: kóty 12\/12 · šipky 24\/24/);
    }
  });

  it("zahloubení, hloubka a Ø v popisu: PDF je kreslí čarami (písmo je nemá), DXF / SVG jako znaky – počty sedí", async () => {
    const out = await sheet([{ id: "c1", view: "top", type: "callout", tip: [0, 20], at: [30, 45], lines: ["4× Ø6,6", "⌴ Ø11 ↧ 6,4"] } as DrawingAnnotation]);
    for (const fmt of ["pdf", "dxf", "svg"] as const) {
      const f = await drawingFile(out, fmt, { base: "t", title: "Deska" });
      const r = await verifyDrawingOutput([{ out, name: "List 1" }], fmt, f.data);
      expect(r.errors, fmt).toEqual([]);
      const c = r.sheets[0].counts;
      expect(c.callouts, fmt).toEqual({ exp: 1, got: 1 });
      expect(c.cbore, fmt).toEqual({ exp: 1, got: 1 });
      expect(c.depth, fmt).toEqual({ exp: 1, got: 1 });
      expect(c.dia, fmt).toEqual({ exp: 2, got: 2 });
      expect(c.arrows, fmt).toEqual({ exp: 1, got: 1 });
    }
  });

  it("uměle poškozený export (chybí značka drsnosti / šipka / text kóty) → ✗ s výpisem", async () => {
    const out = await sheet(twelve());
    // DXF bez textu drsnosti
    const dxf = new TextDecoder().decode((await drawingFile(out, "dxf", { base: "t", title: "D" })).data);
    const cut = dxf.replace(/0\nTEXT\n8\n\w+\n10\n[^\n]+\n20\n[^\n]+\n30\n0\n40\n[^\n]+\n1\nRa 1,6\n/, "");
    expect(cut).not.toBe(dxf);
    const r1 = await verifyDrawingOutput([{ out, name: "List 1" }], "dxf", new TextEncoder().encode(cut));
    expect(r1.state).toBe("mismatch");
    expect(r1.errors.join("\n")).toMatch(/chybí drsnost r1 „Ra 1,6“/);
    expect(r1.errors.join("\n")).toMatch(/drsnost: v souboru 0, na listu 1/);
    // SVG bez jedné šipky
    const svg = new TextDecoder().decode((await drawingFile(out, "svg", { base: "t", title: "D" })).data);
    const noArrow = svg.replace(/<polygon [^>]*\/>/, "");
    const r2 = await verifyDrawingOutput([{ out, name: "List 1" }], "svg", new TextEncoder().encode(noArrow));
    expect(r2.state).toBe("mismatch");
    expect(r2.errors.join("\n")).toMatch(/šipky: v souboru 23, na listu 24/);
    expect(r2.errors.join("\n")).toMatch(/kóty: v souboru 11, na listu 12/);
    // PDF bez textů jedné kóty: list s textem navíc („100“ je na listu dvakrát) – soubor z listu, kterému kóta chybí
    const less = await sheet(twelve().filter((a) => a.id !== "a7"));
    const pdf = (await drawingFile(less, "pdf", { base: "t", title: "D" })).data;
    const r3 = await verifyDrawingOutput([{ out, name: "List 1" }], "pdf", pdf);
    expect(r3.state).toBe("mismatch");
    expect(r3.errors.join("\n")).toMatch(/chybí kóta a7/);
    expect(r3.errors.join("\n")).toMatch(/kóty: v souboru 11, na listu 12/);
  });

  it("oříznutí mimo list a překryv textů kót", async () => {
    const out = await sheet([dim("front", "horizontal", [-50, 0], [50, 0], 8), dim("front", "horizontal", [-40, 0], [40, 0], 8)]);
    const svg = (await drawingFile(out, "svg", { base: "t", title: "D" })).data;
    const r = await verifyDrawingOutput([{ out, name: "List 1" }], "svg", svg);
    expect(r.state).toBe("ok");
    expect(r.warnings.join("\n")).toMatch(/texty kót „100“ a „80“ se překrývají/);
    // text kóty za okrajem listu
    const far = await sheet([dim("front", "vertical", [50, 0], [50, -20], 352)]);
    const r2 = await verifyDrawingOutput([{ out: far, name: "List 1" }], "dxf", (await drawingFile(far, "dxf", { base: "t", title: "D" })).data);
    expect(r2.state).toBe("mismatch");
    expect(r2.errors.join("\n")).toMatch(/mimo list|přesahuje list/);
  });

  it("víc listů: PDF o dvou stránkách a ZIP DXF; jiný počet stránek = ✗; PNG = neověřeno", async () => {
    const a = await sheet(twelve());
    const b = await sheet([dim("front", "horizontal", [-50, 0], [50, 0], 8)]);
    const sheets = [
      { out: a, name: "List 1" },
      { out: b, name: "List 2" },
    ];
    for (const fmt of ["pdf", "dxf"] as const) {
      const f = await drawingFileSheets(sheets, fmt, { base: "t", title: "D" });
      const r = await verifyDrawingOutput(sheets, fmt, f.data);
      expect(r.errors, fmt).toEqual([]);
      expect(r.sheets.map((s) => s.counts.dims.got), fmt).toEqual([12, 1]);
    }
    const one = await drawingFile(a, "pdf", { base: "t", title: "D" });
    const r = await verifyDrawingOutput(sheets, "pdf", one.data);
    expect(r.state).toBe("mismatch");
    expect(r.errors.join("\n")).toMatch(/listů v souboru 1, exportováno 2/);
    expect((await verifyDrawingOutput(sheets, "png", new Uint8Array())).state).toBe("unverified");
  });

  it("čtečky: PDF text s kotvou a šířkou, DXF \\U+ a zarovnání, SVG oblouk", async () => {
    const out = await sheet(twelve());
    const pdf = await readPdfPages((await drawingFile(out, "pdf", { base: "t", title: "D" })).data);
    expect(pdf).toHaveLength(1);
    expect(pdf[0].w).toBeCloseTo(420, 1);
    expect(pdf[0].texts.some((t) => t.s === "Ra 1,6")).toBe(true);
    const dxf = readDxfPage("0\nSECTION\n2\nENTITIES\n0\nTEXT\n8\nKOTY\n10\n5\n20\n5\n40\n2.52\n1\n\\U+00D840\n50\n-90\n72\n1\n11\n10\n21\n20\n0\nENDSEC\n0\nEOF\n", { w: 100, h: 100 });
    expect(dxf.texts[0]).toMatchObject({ s: "Ø40", x: 10, y: 80, rot: 90, anchor: "middle" });
    expect(dxf.texts[0].size).toBeCloseTo(3.5, 6);
    const svg = readSvgPage('<svg viewBox="0 0 10 10"><path d="M0 5 A5 5 0 0 1 10 5"/></svg>');
    expect(svg.lines[0].length).toBeGreaterThan(10);
    expect(svg.lines[0].every(([x, y]) => Math.abs(Math.hypot(x - 5, y - 5) - 5) < 1e-6)).toBe(true);
  });
});
