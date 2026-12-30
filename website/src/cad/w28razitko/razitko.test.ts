/** Vlna 28 (RZ28-01, 02, 05): model vlastního razítka, úpravy, parita s vestavěnými šablonami a rozhodnutí podle tarifu. */
import { describe, expect, it } from "vitest";
import type { DrawingMeta, DText, Poly } from "../drawing";
import { drawTitleBlock, layoutFromTemplate, titleBlockSize, TITLE_TEMPLATES } from "../title-block";
import { blankLayout, insertLine, mergeCells, removeLine, resizeLine, setCell, setSide, splitCell, startLayout } from "./edit";
import { cellAt, cleanLayout, edgeWidth, layoutH, layoutW, missingData, parseCell, cellName, spanC, spanR, type TitleLayout } from "./layout";
import { titleRight, withTitleRight } from "./right";

const META = { name: "Příruba s velmi dlouhým názvem ložiskového tělesa", number: "MN-2041-07", author: "J. Novák", checkedBy: "P. Malý", approvedBy: "", revision: "B", date: "2026-12-01", company: "Firma s.r.o.", customer: "Odběratel", project: "P-7", stock: "Ø80 × 30", quantity: "4", tolerance: "ISO 2768-mK", roughness: "Ra 3,2", material: "1.4301", heatTreatment: "kalit", hardness: "58 HRC", surfaceTreatment: "černit", edges: "ISO 13715", massKg: 1.234, sheetIndex: 1, sheetCount: 2 } as unknown as DrawingMeta;
const draw = (meta: DrawingMeta) => {
  const polys: Poly[] = [];
  const texts: DText[] = [];
  const info = drawTitleBlock({ W: 210, H: 297, margin: 10, ctx: { scale: 1, format: "A4", projection: "first", massKg: 1.234 } as never, meta, polys, texts } as never);
  return { polys, texts, info };
};
/** každý dílec mřížky patří právě jednomu políčku */
const whole = (l: TitleLayout) => {
  const n = l.cells.reduce((s, x) => s + spanR(x) * spanC(x), 0);
  expect(n).toBe(l.rows.length * l.cols.length);
  for (let r = 0; r < l.rows.length; r++) for (let c = 0; c < l.cols.length; c++) expect(cellAt(l, r, c)).toBeTruthy();
  expect(cleanLayout(JSON.parse(JSON.stringify(l)))).toEqual(l);
};

describe("vlastní razítko – parita", () => {
  for (const t of TITLE_TEMPLATES)
    it(`${t}: mřížka vestavěné šablony kreslí totéž`, () => {
      for (const extra of [{}, { hardness: "", surfaceTreatment: "", heatTreatment: "", tolTable: ["±0,2", "±0,1", "±0,05", "±0,01"] }]) {
        const a = draw({ ...META, ...extra, template: t } as DrawingMeta);
        const b = draw({ ...META, ...extra, template: t, layout: layoutFromTemplate(t) } as DrawingMeta);
        expect(b.polys).toEqual(a.polys);
        expect(b.texts).toEqual(a.texts);
        expect(titleBlockSize({ ...META, ...extra, layout: layoutFromTemplate(t) } as DrawingMeta)).toEqual(titleBlockSize({ ...META, ...extra, template: t } as DrawingMeta));
      }
      whole(layoutFromTemplate(t));
      const s = startLayout(t);
      whole(s);
      expect([layoutW(s), layoutH(s), s.cells.length]).toEqual([layoutW(layoutFromTemplate(t)), layoutH(layoutFromTemplate(t)), layoutFromTemplate(t).cells.length]);
      expect(Math.min(...s.cols, ...s.rows)).toBeGreaterThanOrEqual(3);
    });
});

describe("vlastní razítko – úpravy", () => {
  it("adresy políček", () => {
    for (const s of ["A1", "B2", "Z9", "AB12"]) expect(cellName(parseCell(s)!)).toBe(s);
    expect(parseCell("1A")).toBeNull();
  });
  it("vložit, odebrat, sloučit, rozdělit a změnit rozměr drží celou mřížku", () => {
    let l = blankLayout(120, 40, 4, 4);
    whole(l);
    l = insertLine(l, "c", 2, 15);
    expect(layoutW(l)).toBe(135);
    l = insertLine(l, "r", 4, 10);
    expect([layoutH(l), l.rows.length]).toEqual([50, 5]);
    l = mergeCells(l, { r0: 0, c0: 0, r1: 1, c1: 2 });
    expect(cellAt(l, 1, 2)).toMatchObject({ r: 0, c: 0, rs: 2, cs: 3 });
    whole(l);
    l = insertLine(l, "c", 1, 5);
    expect(cellAt(l, 0, 0)).toMatchObject({ cs: 4 });
    l = removeLine(l, "c", 1);
    l = removeLine(l, "r", 0);
    whole(l);
    l = splitCell(l, 0, 0);
    whole(l);
    l = splitCell(l, 2, 3, "r");
    whole(l);
    l = resizeLine(l, "c", 0, 12, true);
    expect([l.cols[0], layoutW(l)]).toEqual([12, 135]);
    expect(() => resizeLine(l, "c", 0, 170)).toThrow();
    expect(() => blankLayout(200, 40)).toThrow();
  });
  it("tloušťka rámečku zůstane u svého políčka i po vložení řádku a sloupce", () => {
    let l = setSide(blankLayout(80, 30, 4, 3), 1, 1, ["l", "t", "r", "b"], 1);
    l = insertLine(insertLine(l, "c", 0, 10), "r", 0, 10);
    for (const s of ["v2,2", "v3,2", "h2,2", "h3,2"]) expect(edgeWidth(l, s)).toBe(1);
    expect(edgeWidth(l, "v0,0")).toBe(0.7);
    l = removeLine(removeLine(l, "c", 0), "r", 0);
    for (const s of ["v1,1", "v2,1", "h1,1", "h2,1"]) expect(edgeWidth(l, s)).toBe(1);
  });
  it("cizí soubor: neplatná mřížka se odmítne, neznámé hodnoty se zahodí", () => {
    expect(cleanLayout({ cols: [10], rows: [10], cells: [{ r: 0, c: 0 }, { r: 0, c: 0 }] })).toBeNull();
    expect(cleanLayout({ cols: [500], rows: [10], cells: [] })).toBeNull();
    expect(cleanLayout({ cols: [10, 10], rows: [10], cells: [{ r: 0, c: 0, k: "name", color: "red\"/>", size: 999, img: { src: "https://x/y.png", w: 1, h: 1 } }] })!.cells).toEqual([{ r: 0, c: 0, k: "name" }, { r: 0, c: 1 }]);
  });
  it("chybějící povinné údaje se vyjmenují", () => {
    expect(missingData(layoutFromTemplate("toolmaker"))).toEqual([]);
    expect(missingData(blankLayout())).toContain("number");
  });
});

describe("vlastní razítko – vykreslení", () => {
  it("rámečky, barvy, volný text, vlastní údaj a prázdná políčka", () => {
    let l = blankLayout(100, 30, 2, 3);
    l = setCell(l, 0, 0, { k: "text", text: "Výroba přesných dílů\nPraha", bold: true, color: "#e03930", align: "center", font: "slab" });
    l = setCell(l, 0, 1, { k: "own", text: "Číslo zakázky", bg: "#eeeeee" });
    l = setCell(l, 1, 0, { k: "number", size: 5 });
    l = setSide(l, 1, 0, ["b"], 0);
    l = setSide(l, 1, 0, ["l"], 1.4);
    const { polys, texts, info } = draw({ ...META, tolerance: "", roughness: "", layout: l, own: { "Číslo zakázky": "Z-26-118" } } as DrawingMeta);
    expect(texts.filter((t) => t.font === "slab").map((t) => t.s)).toEqual(["Výroba přesných dílů", "Praha"]);
    expect(texts.find((t) => t.s === "Z-26-118")).toBeTruthy();
    expect(texts.find((t) => t.s === "MN-2041-07")).toMatchObject({ size: 5 });
    expect(polys.some((p) => p.fill && p.color === "#eeeeee")).toBe(true);
    expect(polys.some((p) => p.thick && p.width === 1.4)).toBe(true);
    // bez čáry pod políčkem A2: na y = spodek − 10 nevede v levé půlce nic
    const y = 297 - 10 - 10;
    expect(polys.some((p) => !p.fill && p.pts.length === 2 && p.pts.every((q) => Math.abs(q[1] - y) < 1e-6) && Math.min(p.pts[0][0], p.pts[1][0]) < 148)).toBe(false);
    expect(info).toMatchObject({ own: true, w: 180, x: 20 });
    // všechny texty políček leží uvnitř svého rámečku
    for (const f of info.fields.filter((q) => q.where === "cell")) expect(f.rows!.length).toBe(f.lines);
  });
});

describe("kdo smí vlastní razítko", () => {
  const plan = (own_sheet: boolean) => ({ on: true, email: "a@b.cz", me: { plan: { own_sheet } }, error: null }) as never;
  const l = layoutFromTemplate("compact");
  const meta = { ...META, layout: l } as DrawingMeta;
  it("placená verze vypnutá: vše jako dosud", () => {
    expect(titleRight({ on: false, email: null, me: null })).toBe("own");
    expect(withTitleRight(meta, "own")).toBe(meta);
  });
  it("zapnutá: nepřihlášený a tarif zdarma pevné razítko, placený vlastní, výpadek serveru vlastní", () => {
    expect(titleRight({ on: true, email: null, me: null })).toBe("fixed");
    expect(titleRight(plan(false))).toBe("fixed");
    expect(titleRight(plan(true))).toBe("own");
    expect(titleRight({ on: true, email: "a@b.cz", me: null })).toBe("own");
  });
  it("pevné razítko: MCAD software místo loga, firma v patičce, dokument beze změny", () => {
    const f = withTitleRight(meta, "fixed");
    expect(meta.layout).toBe(l);
    expect(withTitleRight(f, "fixed")).toEqual(f);
    const { texts, info } = draw(f);
    expect(texts.some((t) => t.s === "MCAD software")).toBe(true);
    expect(texts.some((t) => t.s.includes("Firma s.r.o."))).toBe(true);
    expect(info.own).toBeUndefined();
    expect(draw(meta).texts.some((t) => t.s === "MCAD software")).toBe(false);
  });
});
