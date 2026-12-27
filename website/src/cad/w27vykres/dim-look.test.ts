/** Doplňky výkresu z modelu, bod 3: firemní styl kót – text cs/en/de, uložení, výchozí, soubor, list, DXF a skript. */
import { afterEach, beforeAll, expect, it } from "vitest";
import { docToScript } from "../doc-script";
import { annotationGeometry, dimLabel, toDxf, type DrawingOptions, type DrawingResult } from "../drawing";
import { newSheetOptions } from "../drawing-agent";
import { loadSettings, saveSettings } from "../settings";
import type { DrawingAnnotation } from "../types";
import { testKit } from "../w26vykres/testkit";
import { cleanDimLook, dimLookFile, readDimLookFile, setDimLook, type DimLook } from "./dim-look";
import { parseLook, withLook } from "./dim-look-cmd";

let run: Awaited<ReturnType<typeof testKit>>;
const st0 = loadSettings();
beforeAll(async () => {
  run = await testKit();
}, 120000);
afterEach(() => {
  setDimLook(null);
  saveSettings({ ...st0 });
});
const DIL = ['nový díl "Deska"', "kvádr 90 60 20", "díra 14 skrz v 25 30", "materiál 1.0570", "výkres nový"];
const lookOf = (r: Awaited<ReturnType<typeof run>>, i = 0) => (r.ws.present().drawings![i].options as Partial<DrawingOptions>).dimLook;
const T = (s: string) => s.split(" ").map((w) => ({ s: w }) as never);

it("rozbor cs/en/de dává totéž, čárka i tečka, meze a neznámá slova jsou chyba", () => {
  const want = { op: "look", act: "set", look: { text: 5, arrow: "slash", size: 4, width: 0.35, dec: 2, zeros: true, sep: "." } };
  expect(parseLook(T("styl kót písmo 5 šipka čárka velikost 4 čára 0,35 místa 2 nuly ano oddělovač tečka"))).toEqual(want);
  expect(parseLook(T("dimension style text 5 arrow slash size 4 line 0.35 decimals 2 zeros yes separator point"))).toEqual(want);
  expect(parseLook(T("maßstil schrift 5 pfeil strich größe 4 linie 0,35 stellen 2 nullen ja trennzeichen punkt"))).toEqual(want);
  expect(parseLook(T("styl kót uložit Firma výchozí"))).toEqual({ op: "look", act: "save", name: "Firma", def: true });
  expect(parseLook(T("styl kót norma všechny listy"))).toEqual({ op: "look", act: "reset", all: true });
  expect(parseLook(T("razítko firma"))).toBeNull();
  for (const bad of ["styl kót písmo 50", "styl kót písmo", "styl kót barva 3", "styl kót šipka kulatá", "styl kót místa 1,5", "styl kót uložit"]) expect(() => parseLook(T(bad)), bad).toThrow();
});

it("výchozí hodnoty se neukládají, změněný styl nenese cizí název, soubor tam a zpět", () => {
  expect(cleanDimLook({ text: 3.5, arrow: "filled", size: 3 })).toBeUndefined();
  const saved = [{ name: "Firma", look: { text: 5 } as DimLook }];
  expect(withLook({ name: "Firma", text: 5 }, { size: 4 }, saved)).toEqual({ text: 5, size: 4 });
  expect(withLook({ text: 5 }, { text: null }, saved)).toBeUndefined();
  const f = dimLookFile({ name: "Styl Č. 1", look: { text: 5, arrow: "dot" } });
  expect(f.name).toBe("styl-c-1.kotstyl.json");
  expect(readDimLookFile(f.text)).toEqual({ name: "Styl Č. 1", look: { text: 5, arrow: "dot" } });
  for (const t of ["{", '{"app":"jine"}', f.text.replace("5", "500")]) expect(() => readDimLookFile(t, "x.json")).toThrow();
});

it("geometrie: velikost písma, zakončení, vynášecí čáry, tloušťka a hodnoty; bez stylu beze změny", () => {
  const dims = [
    { id: "a", type: "dim", view: "front", kind: "horizontal", a: [0, 0], b: [46.5, 0], offset: -11, tolerance: { kind: "sym", v: 0.1 } },
    { id: "c", type: "dim", view: "front", kind: "radius", c: [14, 8], r: 4, ang: -50, offset: 14 },
  ] as unknown as DrawingAnnotation[];
  const g = (dimLook: DimLook | null) => annotationGeometry({ sheet: { name: "A4", w: 297, h: 210 }, views: [{ key: "front", px: 50, py: 50, s: 1, x0: 0, y0: 0, w: 46.5, h: 16 }], scaleValue: 1, dimLook } as unknown as DrawingResult, dims);
  const d0 = g(null);
  expect(d0.polys.filter((p) => p.fill)).toHaveLength(3);
  expect(d0.texts.every((t) => t.size === 3.5)).toBe(true);
  const d = g({ text: 5, arrow: "slash", size: 4, gap: 0, over: 3, width: 0.5, dec: 2, zeros: true, sep: "." });
  expect(d.texts.find((t) => t.s.includes("46.50"))!.size).toBe(5);
  expect(dimLabel(dims[0] as never, 46.5)).toBe("46.50 ±0.1");
  // čárka jen u délkové kóty, poloměr má šipku
  expect(d.polys.filter((p) => p.fill)).toHaveLength(1);
  const ext = d.polys.filter((p) => p.width === 0.5 && p.pts.length === 2 && Math.abs(p.pts[0][0] - p.pts[1][0]) < 1e-6);
  expect(ext).toHaveLength(2);
  expect(Math.abs(ext[0].pts[1][1] - ext[0].pts[0][1])).toBeCloseTo(14, 6); // 11 + přesah 3, mezera 0
  const dxf = toDxf(210, d.polys, d.texts, { text: 5 });
  expect(dxf).toMatch(/DIMSTYLE\s+2\s+MNCAD/);
  expect(toDxf(210, d0.polys, d0.texts, null)).not.toContain("MNCAD");
});

it("uložit jako výchozí → nový list ho převezme; soubor, skript, všechny listy, smazání a ověřené výstupy", async () => {
  const r = await run([...DIL, "výkres styl kót písmo 5 šipka čárka místa 1 nuly ano oddělovač tečka", 'výkres styl kót uložit "Firma" výchozí', "výkres list přidat", "výkres styl kót", "výkres styl kót export", "výkres ověřit výstup pdf", "výkres ověřit výstup dxf", "výkres ověřit výstup dwg"]);
  expect(r.errors.map((e) => e.text)).toEqual([]);
  expect(r.txt).not.toMatch(/nevyužit/);
  const look = { name: "Firma", text: 5, arrow: "slash", dec: 1, zeros: true, sep: "." };
  expect(lookOf(r)).toEqual(look);
  expect(lookOf(r, 1)).toEqual(look);
  expect(newSheetOptions().dimLook).toEqual(look);
  for (const f of ["PDF", "DXF", "DWG"]) expect(r.txt).toMatch(new RegExp(`${f}[^\n]*ověřen`));
  const doc = r.ws.present();
  saveSettings({ ...st0 });
  expect(newSheetOptions().dimLook).toBeUndefined();
  for (const lang of ["cs", "en", "de"] as const) {
    const back = await run(docToScript(doc, { lang } as never).text.split("\n"));
    expect(back.errors.map((e) => e.text)).toEqual([]);
    expect({ ...lookOf(back), name: "Firma" }, lang).toEqual(look);
  }
  const x = await run([...DIL, 'výkres styl kót použít "Neznámý"', "výkres styl kót písmo 5", "výkres styl kót norma"]);
  expect(x.errors).toHaveLength(1);
  expect(lookOf(x)).toBeUndefined();
}, 400000);
